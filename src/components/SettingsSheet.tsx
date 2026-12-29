import { useState, useEffect } from 'react';
import { Eye, EyeOff, Trash2, Check, KeyRound, Activity, Bell, Volume2 } from 'lucide-react';
import { AppSettings } from '../types';
import { ModalSheet, SectionLabel, WireButton, WireCard, WireToggle } from './ui/Primitives';
import { sfx } from '../lib/sound';

const GEMINI_MODELS = [
  { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash (recommended)' },
  { id: 'gemini-2.0-flash', label: 'gemini-2.0-flash' },
  { id: 'gemini-1.5-flash', label: 'gemini-1.5-flash' },
];

export function SettingsSheet({
  open,
  settings,
  onClose,
  onSave,
  onResetAllData,
  onResetToday,
  onClearApiKey,
  onShowToast,
}: {
  open: boolean;
  settings: AppSettings;
  onClose: () => void;
  onSave: (next: AppSettings) => void;
  onResetToday: () => void;
  onResetAllData: () => void;
  onClearApiKey: () => void;
  onShowToast: (text: string, detail?: string) => void;
}) {
  const [calories, setCalories] = useState(String(settings.targets.calories));
  const [protein, setProtein] = useState(String(settings.targets.protein));
  const [water, setWater] = useState(String(settings.targets.water));
  const [apiKey, setApiKey] = useState(settings.geminiApiKey);
  const [model, setModel] = useState(settings.geminiModel);
  const [showKey, setShowKey] = useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);

  useEffect(() => {
    if (open) {
      setCalories(String(settings.targets.calories));
      setProtein(String(settings.targets.protein));
      setWater(String(settings.targets.water));
      setApiKey(settings.geminiApiKey);
      setModel(settings.geminiModel);
      setConfirmResetAll(false);
    }
  }, [open, settings]);

  const handleSaveTargetsAndKey = () => {
    const kcal = Math.max(800, Math.min(5000, Math.round(Number(calories) || 1650)));
    const prot = Math.max(20, Math.min(250, Math.round(Number(protein) || 55)));
    const wat = Math.max(500, Math.min(8000, Math.round(Number(water) || 2500)));
    sfx.confirm();
    onSave({
      ...settings,
      targets: { calories: kcal, protein: prot, water: wat },
      geminiApiKey: apiKey.trim(),
      geminiModel: model.trim() || 'gemini-2.5-flash',
    });
    onShowToast('Settings saved', `${kcal} kcal • ${prot}g protein • ${wat} ml`);
    onClose();
  };

  return (
    <ModalSheet open={open} title="Settings" onClose={onClose}>
      <div className="space-y-5">
        {/* Sedentary daily targets */}
        <WireCard className="space-y-3">
          <SectionLabel
            right={<Activity className="w-3.5 h-3.5 text-ink/55" strokeWidth={1.6} />}
          >
            Daily Targets (Caregiver Mode)
          </SectionLabel>
          <p className="text-xs text-ink/55 leading-relaxed">
            Default sedentary hospital targets are 1650 kcal, 55g protein, and 2500 ml water.
          </p>
          <div className="grid grid-cols-3 gap-2.5 pt-1">
            <label className="block space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-ink/60">Calories</span>
              <input
                id="setting-calories"
                type="number"
                inputMode="numeric"
                value={calories}
                onChange={(e) => setCalories(e.target.value)}
                className="w-full h-11 px-2.5 bg-base border border-ink/45 font-mono text-sm tabular-nums focus:border-ink focus:outline-none"
              />
              <span className="text-[10px] font-mono text-ink/45">kcal</span>
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-ink/60">Protein</span>
              <input
                id="setting-protein"
                type="number"
                inputMode="numeric"
                value={protein}
                onChange={(e) => setProtein(e.target.value)}
                className="w-full h-11 px-2.5 bg-base border border-ink/45 font-mono text-sm tabular-nums focus:border-ink focus:outline-none"
              />
              <span className="text-[10px] font-mono text-ink/45">grams</span>
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-ink/60">Water</span>
              <input
                id="setting-water"
                type="number"
                inputMode="numeric"
                step="50"
                value={water}
                onChange={(e) => setWater(e.target.value)}
                className="w-full h-11 px-2.5 bg-base border border-ink/45 font-mono text-sm tabular-nums focus:border-ink focus:outline-none"
              />
              <span className="text-[10px] font-mono text-ink/45">ml</span>
            </label>
          </div>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => {
                setCalories('1650');
                setProtein('55');
                setWater('2500');
                sfx.tap();
              }}
              className="text-[11px] uppercase tracking-widest text-ink/60 underline underline-offset-4 hover:text-ink"
            >
              Restore caregiver defaults
            </button>
          </div>
        </WireCard>

        {/* Gemini API key */}
        <WireCard className="space-y-3">
          <SectionLabel
            right={<KeyRound className="w-3.5 h-3.5 text-ink/55" strokeWidth={1.6} />}
          >
            Gemini API Key (Food AI)
          </SectionLabel>
          <p className="text-xs text-ink/55 leading-relaxed">
            Stored locally on this device only. Never hardcoded or shared anywhere else. Offline
            fallback works even without a key.
          </p>
          <div className="relative">
            <input
              id="setting-gemini-key"
              type={showKey ? 'text' : 'password'}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Paste AIza... Gemini key"
              autoComplete="off"
              spellCheck={false}
              className="w-full h-11 pl-3 pr-12 bg-base border border-ink/45 font-mono text-xs focus:border-ink focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowKey((s) => !s)}
              aria-label={showKey ? 'Hide API key' : 'Show API key'}
              className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center border-l border-ink/30 tap-press"
            >
              {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <label className="block space-y-1">
            <span className="text-[10px] uppercase tracking-wider text-ink/60">Model</span>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full h-11 px-2.5 bg-base border border-ink/45 font-mono text-xs focus:border-ink focus:outline-none"
            >
              {GEMINI_MODELS.map((m) => (
                <option key={m.id} value={m.id} className="bg-base text-ink">
                  {m.label}
                </option>
              ))}
            </select>
          </label>

          {settings.geminiApiKey ? (
            <button
              type="button"
              onClick={() => {
                setApiKey('');
                onClearApiKey();
                sfx.tap();
                onShowToast('API key removed');
              }}
              className="text-[11px] uppercase tracking-widest text-ink/60 underline underline-offset-4 hover:text-ink"
            >
              Clear saved key
            </button>
          ) : null}
        </WireCard>

        {/* Live Alert & Sound */}
        <WireCard className="divide-y divide-ink/20 py-2">
          <div className="pb-2">
            <SectionLabel
              right={<Bell className="w-3.5 h-3.5 text-ink/55" strokeWidth={1.6} />}
            >
              Live Alert & Hospital Mode
            </SectionLabel>
            <WireToggle
              id="setting-live-alert"
              label="Show Live Alert Pill"
              description="Ongoing zero-drain status pill with native countdown & inline +250 ml button."
              checked={settings.reminders.liveAlertEnabled}
              onChange={(checked) => {
                sfx.tap();
                onSave({
                  ...settings,
                  reminders: { ...settings.reminders, liveAlertEnabled: checked },
                });
                onShowToast(checked ? 'Live Alert Pill ON' : 'Live Alert Pill OFF');
              }}
            />
          </div>
          <div className="pt-2 space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.18em] text-ink/55 pt-1">
              <Volume2 className="w-3 h-3" /> Audio & Touch
            </div>
            <WireToggle
              id="setting-sound"
              label="Game & Action Sounds"
              description="Keep OFF in quiet hospital wards."
              checked={settings.soundEnabled}
              onChange={(checked) => {
                onSave({ ...settings, soundEnabled: checked });
                onShowToast(checked ? 'Sound ON' : 'Sound muted (Ward mode)');
              }}
            />
            <WireToggle
              id="setting-haptics"
              label="Gentle Haptic Vibration"
              description="Subtle tap feedback for buttons and games."
              checked={settings.hapticsEnabled}
              onChange={(checked) => {
                onSave({ ...settings, hapticsEnabled: checked });
              }}
            />
          </div>
        </WireCard>

        <WireButton
          id="setting-save-btn"
          variant="solid"
          onClick={handleSaveTargetsAndKey}
          className="w-full min-h-[48px]"
        >
          <Check className="w-4 h-4" /> Save Targets & Key
        </WireButton>

        {/* Data management */}
        <WireCard className="space-y-2.5">
          <SectionLabel>Local Data</SectionLabel>
          <div className="grid grid-cols-2 gap-2.5">
            <WireButton
              onClick={() => {
                onResetToday();
                sfx.tap();
                onShowToast("Today's log cleared");
              }}
              className="text-xs"
            >
              Clear Today
            </WireButton>
            {!confirmResetAll ? (
              <WireButton
                onClick={() => {
                  setConfirmResetAll(true);
                  sfx.tap();
                }}
                className="text-xs"
              >
                <Trash2 className="w-3.5 h-3.5" /> Reset All
              </WireButton>
            ) : (
              <WireButton
                variant="solid"
                onClick={() => {
                  onResetAllData();
                  setConfirmResetAll(false);
                  onShowToast('All local data reset');
                  onClose();
                }}
                className="text-xs"
              >
                Confirm Reset
              </WireButton>
            )}
          </div>
          <p className="text-[11px] text-ink/45">
            CareTrack is 100% offline-first. Logs reset automatically at midnight while keeping the
            last 7 days in History.
          </p>
        </WireCard>
      </div>
    </ModalSheet>
  );
}
