import React, { useState, useRef } from 'react';
import { Camera as CapCamera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';
import { Camera, ImagePlus, Sparkles, WifiOff, Check, RotateCcw, Edit3 } from 'lucide-react';
import { FoodEstimateResult, MealEntry } from '../types';
import { estimateFoodOffline, estimateFoodWithGemini } from '../lib/gemini';
import { createId } from '../lib/storage';
import { sfx } from '../lib/sound';
import { SectionLabel, WireButton, WireCard } from './ui/Primitives';

const QUICK_PROMPTS = [
  '2 chapati, 1 katori dal, thoda chawal',
  '1 banana and 1 cup chai',
  '2 boiled eggs, 1 toast',
  '1 bowl khichdi, 1 katori dahi',
];

export function FoodAIView({
  apiKey,
  model,
  onLogMeal,
  onOpenSettings,
  onShowToast,
}: {
  apiKey: string;
  model: string;
  onLogMeal: (meal: MealEntry) => void;
  onOpenSettings: () => void;
  onShowToast: (text: string, detail?: string) => void;
}) {
  const [mode, setMode] = useState<'text' | 'photo'>('text');
  const [textInput, setTextInput] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [photoMime, setPhotoMime] = useState<string>('image/jpeg');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<FoodEstimateResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

  const handleNativePhoto = async (source: CameraSource) => {
    setErrorMsg(null);
    sfx.tap();
    if (Capacitor.isNativePlatform()) {
      try {
        const photo = await CapCamera.getPhoto({
          quality: 72,
          width: 1024,
          allowEditing: false,
          resultType: CameraResultType.Base64,
          source,
          correctOrientation: true,
        });
        if (photo.base64String) {
          const mime = photo.format ? `image/${photo.format === 'jpg' ? 'jpeg' : photo.format}` : 'image/jpeg';
          setPhotoBase64(photo.base64String);
          setPhotoMime(mime);
          setPhotoDataUrl(`data:${mime};base64,${photo.base64String}`);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : '';
        if (!/cancel/i.test(message)) {
          setErrorMsg('Camera or gallery permission unavailable. You can still type or log manually.');
        }
      }
      return;
    }
    fileInputRef.current?.click();
  };

  const handleWebFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const match = dataUrl.match(/^data:(image\/[^;]+);base64,(.+)$/);
      if (match) {
        setPhotoMime(match[1]);
        setPhotoBase64(match[2]);
        setPhotoDataUrl(dataUrl);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleEstimate = async () => {
    setErrorMsg(null);
    const trimmed = textInput.trim();
    if (mode === 'text' && !trimmed) {
      setErrorMsg('Describe your meal in English or Hinglish first.');
      sfx.wrong();
      return;
    }
    if (mode === 'photo' && !photoBase64 && !trimmed) {
      setErrorMsg('Capture a photo or pick from gallery first.');
      sfx.wrong();
      return;
    }

    sfx.tap();

    // Clean offline or missing-key fallback
    if (!isOnline || !apiKey.trim()) {
      if (mode === 'photo' && !trimmed) {
        setResult({
          mealName: 'Photo Meal (Manual)',
          portion: '1 plate / tiffin',
          calories: 320,
          protein: 10,
          carbs: 44,
          fats: 10,
          advice: !isOnline
            ? 'Offline mode: adjust macros below before logging.'
            : 'Add your Gemini API key in Settings for auto photo analysis.',
          source: 'manual',
          confidence: 'low',
        });
        setErrorMsg(
          !isOnline
            ? 'You are offline. Opened manual edit mode.'
            : 'No Gemini API key set. Opened manual edit mode.'
        );
        return;
      }
      const fallback = estimateFoodOffline(trimmed);
      setResult(fallback);
      setErrorMsg(
        !isOnline
          ? 'Offline — estimated locally from Indian food reference.'
          : 'No Gemini key saved — used offline estimator. Add key in Settings for AI.'
      );
      return;
    }

    setLoading(true);
    try {
      const est = await estimateFoodWithGemini({
        apiKey,
        model,
        text: trimmed,
        imageBase64: mode === 'photo' ? photoBase64 ?? undefined : undefined,
        imageMimeType: mode === 'photo' ? photoMime : undefined,
      });
      setResult(est);
      sfx.match();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Gemini right now.';
      if (trimmed) {
        setResult(estimateFoodOffline(trimmed));
        setErrorMsg(`${msg} Loaded offline estimate instead.`);
      } else {
        setResult({
          mealName: 'Manual Meal',
          portion: '1 serving',
          calories: 280,
          protein: 9,
          carbs: 38,
          fats: 9,
          advice: 'Adjust values manually to match your meal.',
          source: 'manual',
          confidence: 'low',
        });
        setErrorMsg(`${msg} Adjust manually below.`);
      }
      sfx.wrong();
    } finally {
      setLoading(false);
    }
  };

  const openManualEntry = () => {
    sfx.tap();
    setErrorMsg(null);
    setResult({
      mealName: textInput.trim().slice(0, 40) || 'Custom Meal',
      portion: '1 serving',
      calories: 250,
      protein: 8,
      carbs: 32,
      fats: 8,
      advice: 'Manual entry. Keep evening snacks light and protein-rich.',
      source: 'manual',
    });
  };

  const handleLogMeal = () => {
    if (!result) return;
    const entry: MealEntry = {
      id: createId('meal'),
      name: result.mealName.trim() || 'Logged Meal',
      portion: result.portion.trim() || '1 serving',
      calories: Math.max(0, Math.round(Number(result.calories) || 0)),
      protein: Math.max(0, Math.round((Number(result.protein) || 0) * 10) / 10),
      carbs: Math.max(0, Math.round((Number(result.carbs) || 0) * 10) / 10),
      fats: Math.max(0, Math.round((Number(result.fats) || 0) * 10) / 10),
      advice: result.advice,
      source: result.source,
      timestamp: Date.now(),
    };
    onLogMeal(entry);
    sfx.confirm();
    onShowToast('Meal logged', `${entry.name} • ${entry.calories} kcal • ${entry.protein}g P`);
    setResult(null);
    setTextInput('');
    setPhotoDataUrl(null);
    setPhotoBase64(null);
    setErrorMsg(null);
  };

  return (
    <div className="space-y-4">
      {/* Status Banner */}
      <div className="flex items-center justify-between gap-2 border-b border-ink/20 pb-2.5 text-[11px] font-mono">
        <div className="flex items-center gap-1.5 text-ink/70">
          {!isOnline ? (
            <>
              <WifiOff className="w-3.5 h-3.5" /> OFFLINE FALLBACK
            </>
          ) : apiKey.trim() ? (
            <>
              <Sparkles className="w-3.5 h-3.5" /> GEMINI READY
            </>
          ) : (
            <span className="text-ink/55">OFFLINE ESTIMATOR MODE</span>
          )}
        </div>
        {!apiKey.trim() ? (
          <button
            type="button"
            onClick={onOpenSettings}
            className="border border-ink/40 px-2 py-1 uppercase tracking-wider tap-press"
          >
            Add API Key
          </button>
        ) : (
          <span className="text-ink/45 uppercase truncate max-w-[140px]">{model}</span>
        )}
      </div>

      {/* Dual Mode Switcher */}
      <div className="grid grid-cols-2 border border-ink/50">
        <button
          id="food-mode-text"
          type="button"
          onClick={() => {
            setMode('text');
            setErrorMsg(null);
            sfx.tap();
          }}
          className={`min-h-[44px] text-xs font-mono uppercase tracking-widest flex items-center justify-center gap-2 transition-colors ${
            mode === 'text' ? 'bg-ink text-base font-semibold' : 'bg-base text-ink/70 tap-press'
          }`}
        >
          <Edit3 className="w-3.5 h-3.5" /> Text / Hinglish
        </button>
        <button
          id="food-mode-photo"
          type="button"
          onClick={() => {
            setMode('photo');
            setErrorMsg(null);
            sfx.tap();
          }}
          className={`min-h-[44px] text-xs font-mono uppercase tracking-widest flex items-center justify-center gap-2 border-l border-ink/50 transition-colors ${
            mode === 'photo' ? 'bg-ink text-base font-semibold' : 'bg-base text-ink/70 tap-press'
          }`}
        >
          <Camera className="w-3.5 h-3.5" /> Photo Mode
        </button>
      </div>

      {/* Input Card */}
      <WireCard className="space-y-3.5">
        {mode === 'photo' ? (
          <div className="space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleWebFilePick}
              className="hidden"
            />
            {photoDataUrl ? (
              <div className="space-y-2">
                <div className="border border-ink/40 overflow-hidden bg-base">
                  <img
                    src={photoDataUrl}
                    alt="Selected meal preview"
                    className="w-full max-h-56 object-cover grayscale"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono text-ink/55">
                  <span>Image preview (grayscale filter saves contrast)</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoDataUrl(null);
                      setPhotoBase64(null);
                      sfx.tap();
                    }}
                    className="underline underline-offset-4 hover:text-ink"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <WireButton
                  id="btn-capture-camera"
                  onClick={() => void handleNativePhoto(CameraSource.Camera)}
                  className="flex-col py-5 min-h-[96px] text-xs"
                >
                  <Camera className="w-5 h-5" strokeWidth={1.6} />
                  <span>Take Photo</span>
                </WireButton>
                <WireButton
                  id="btn-pick-gallery"
                  onClick={() => void handleNativePhoto(CameraSource.Photos)}
                  className="flex-col py-5 min-h-[96px] text-xs"
                >
                  <ImagePlus className="w-5 h-5" strokeWidth={1.6} />
                  <span>From Gallery</span>
                </WireButton>
              </div>
            )}
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Optional note (e.g. half bowl rice, less oil)"
              className="w-full h-11 px-3 bg-base border border-ink/40 text-sm focus:border-ink focus:outline-none"
            />
          </div>
        ) : (
          <div className="space-y-3">
            <label className="block space-y-1.5">
              <span className="text-[11px] uppercase tracking-[0.16em] text-ink/60">
                What did you eat? (English or Hinglish)
              </span>
              <textarea
                id="food-text-input"
                rows={3}
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder='e.g. "2 chapati, 1 katori dal, thoda chawal" or "1 banana and 1 cup chai"'
                className="w-full p-3 bg-base border border-ink/45 text-sm leading-relaxed focus:border-ink focus:outline-none resize-none"
              />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => {
                    setTextInput(chip);
                    sfx.tap();
                  }}
                  className="border border-ink/30 px-2.5 py-1.5 text-[11px] text-ink/75 tap-press hover:border-ink"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-2 pt-1">
          <WireButton
            id="btn-estimate-food"
            variant="solid"
            disabled={loading}
            onClick={() => void handleEstimate()}
            className="w-full min-h-[48px]"
          >
            <Sparkles className="w-4 h-4" strokeWidth={1.7} />
            {loading ? 'Analyzing Meal...' : 'Estimate Nutrition'}
          </WireButton>
          <button
            id="btn-manual-entry"
            type="button"
            onClick={openManualEntry}
            className="min-h-[38px] text-[11px] font-mono uppercase tracking-widest text-ink/60 hover:text-ink underline underline-offset-4"
          >
            Enter macros manually
          </button>
        </div>

        {errorMsg ? (
          <div className="border border-ink/50 p-2.5 text-xs text-ink/85 leading-snug">
            {errorMsg}
          </div>
        ) : null}
      </WireCard>

      {/* Editable Result Card */}
      {result ? (
        <WireCard className="space-y-4 border-ink">
          <SectionLabel
            right={
              <span className="text-[10px] font-mono uppercase border border-ink/35 px-1.5 py-0.5 text-ink/70">
                {result.source === 'manual' ? 'Manual / Offline' : result.source}
              </span>
            }
          >
            Review & Edit Before Logging
          </SectionLabel>

          {/* Advice line */}
          <div className="border-l-2 border-ink pl-3 py-1 text-xs text-ink/85 leading-relaxed">
            {result.advice}
          </div>

          <div className="space-y-2.5">
            <label className="block space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-ink/55">Meal Name</span>
              <input
                id="est-meal-name"
                type="text"
                value={result.mealName}
                onChange={(e) => setResult({ ...result, mealName: e.target.value })}
                className="w-full h-11 px-3 bg-base border border-ink/45 text-sm focus:border-ink focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-ink/55">Portion</span>
              <input
                id="est-meal-portion"
                type="text"
                value={result.portion}
                onChange={(e) => setResult({ ...result, portion: e.target.value })}
                className="w-full h-11 px-3 bg-base border border-ink/45 text-sm focus:border-ink focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-4 gap-2">
            <label className="block space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-ink/55">Kcal</span>
              <input
                id="est-calories"
                type="number"
                inputMode="numeric"
                value={result.calories}
                onChange={(e) => setResult({ ...result, calories: Number(e.target.value) })}
                className="w-full h-11 px-2 bg-base border border-ink/45 font-mono text-sm tabular-nums text-center focus:border-ink focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-ink/55">Prot (g)</span>
              <input
                id="est-protein"
                type="number"
                inputMode="decimal"
                step="0.5"
                value={result.protein}
                onChange={(e) => setResult({ ...result, protein: Number(e.target.value) })}
                className="w-full h-11 px-2 bg-base border border-ink/45 font-mono text-sm tabular-nums text-center focus:border-ink focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-ink/55">Carb (g)</span>
              <input
                id="est-carbs"
                type="number"
                inputMode="decimal"
                step="0.5"
                value={result.carbs}
                onChange={(e) => setResult({ ...result, carbs: Number(e.target.value) })}
                className="w-full h-11 px-2 bg-base border border-ink/45 font-mono text-sm tabular-nums text-center focus:border-ink focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-ink/55">Fat (g)</span>
              <input
                id="est-fats"
                type="number"
                inputMode="decimal"
                step="0.5"
                value={result.fats}
                onChange={(e) => setResult({ ...result, fats: Number(e.target.value) })}
                className="w-full h-11 px-2 bg-base border border-ink/45 font-mono text-sm tabular-nums text-center focus:border-ink focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1">
            <WireButton
              onClick={() => {
                setResult(null);
                sfx.tap();
              }}
              className="text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Clear
            </WireButton>
            <WireButton
              id="btn-log-meal"
              variant="solid"
              onClick={handleLogMeal}
              className="col-span-2 min-h-[48px]"
            >
              <Check className="w-4 h-4" /> Log This Meal
            </WireButton>
          </div>
        </WireCard>
      ) : null}
    </div>
  );
}
