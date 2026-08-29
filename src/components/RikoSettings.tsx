import React, { useState } from 'react';
import { Stats } from '../types';
import { 
  Settings, 
  User, 
  Key, 
  BarChart2, 
  Volume2, 
  VolumeX, 
  Heart, 
  Eye, 
  EyeOff, 
  Sparkles, 
  Info,
  Server,
  Upload,
  Play
} from 'lucide-react';

interface RikoSettingsProps {
  userName: string;
  setUserName: (name: string) => void;
  userApiKey: string;
  setUserApiKey: (key: string) => void;
  stats: Stats;
  voiceEnabled: boolean;
  setVoiceEnabled: (enabled: boolean) => void;
  isVrmLoaded: boolean;
  aiProvider: 'gemini' | 'openrouter';
  setAiProvider: (provider: 'gemini' | 'openrouter') => void;
  aiModel: string;
  setAiModel: (model: string) => void;
  voiceEngine: 'prebuilt' | 'cloned';
  setVoiceEngine: (engine: 'prebuilt' | 'cloned') => void;
}

export default function RikoSettings({
  userName,
  setUserName,
  userApiKey,
  setUserApiKey,
  stats,
  voiceEnabled,
  setVoiceEnabled,
  isVrmLoaded,
  aiProvider,
  setAiProvider,
  aiModel,
  setAiModel,
  voiceEngine,
  setVoiceEngine
}: RikoSettingsProps) {
  const [showApiKey, setShowApiKey] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState("");
  const [elevenLabsKey, setElevenLabsKey] = useState(() => localStorage.getItem("riko_elevenlabs_key") || "");
  const [elevenLabsVoiceId, setElevenLabsVoiceId] = useState(() => localStorage.getItem("riko_elevenlabs_voice_id") || "");

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.endsWith(".wav") && file.type !== "audio/wav") {
      setUploadMessage("❌ Please upload a valid .wav file.");
      return;
    }

    setIsUploading(true);
    setUploadMessage("Analyzing vocal frequencies...");

    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64 = (reader.result as string).split(",")[1];
        const res = await fetch("/api/upload-voice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ audioData: base64 })
        });
        const data = await res.json();
        if (data.success) {
          setUploadMessage("✨ Clone pattern extracted! Custom .wav vocal signature active.");
        } else {
          setUploadMessage(`❌ Upload failed: ${data.error || "Unknown error"}`);
        }
        setIsUploading(false);
      };
      reader.readAsDataURL(file);
    } catch (err: any) {
      setUploadMessage(`❌ Error cloning voice: ${err.message || err}`);
      setIsUploading(false);
    }
  };

  const handleCreateElevenLabsVoice = async () => {
    if (!elevenLabsKey.trim()) {
      setUploadMessage("❌ Please enter an ElevenLabs API key first.");
      return;
    }
    setIsUploading(true);
    setUploadMessage("Connecting and generating voice profile...");

    try {
      // Save key
      localStorage.setItem("riko_elevenlabs_key", elevenLabsKey.trim());

      const res = await fetch("/api/elevenlabs/voices/add", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          apiKey: elevenLabsKey.trim()
        })
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "ElevenLabs API rejected request. Check your key tier.");
      }

      const data = await res.json();
      if (data.voice_id) {
        setElevenLabsVoiceId(data.voice_id);
        localStorage.setItem("riko_elevenlabs_voice_id", data.voice_id);
        setUploadMessage(`✨ Connected! ElevenLabs Voice ID: ${data.voice_id}`);
      } else {
        throw new Error("Voice ID not returned");
      }
    } catch (err: any) {
      setUploadMessage(`❌ ElevenLabs Clone Error: ${err.message || err}`);
    } finally {
      setIsUploading(false);
    }
  };

  // Compute stats details
  const expNeeded = stats.level * 100;
  const expPercentage = Math.min(100, Math.floor((stats.exp / expNeeded) * 100));

  // Custom rank labels
  const getRankLabel = (level: number) => {
    if (level <= 1) return "Teasing Acquaintance (Baka Level)";
    if (level <= 3) return "Secret Admirer (Timid)";
    if (level <= 5) return "Tsundere Companion (Blushing)";
    return "Beloved Senpai (Eternal Love)";
  };

  const handleSaveName = (name: string) => {
    setUserName(name);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2000);
  };

  const handleApiKeyChange = (key: string) => {
    setUserApiKey(key);
    localStorage.setItem('riko_custom_api_key', key);
  };

  // Determine current active AI status
  const getAiStatus = () => {
    if (userApiKey && userApiKey.trim() !== "") {
      const isOR = userApiKey.trim().startsWith("sk-or-") || aiProvider === 'openrouter';
      if (isOR) {
        return {
          label: "OPENROUTER ONLINE",
          desc: `Using your custom OpenRouter API Key with model "${aiModel}". Direct secure responses!`,
          color: "bg-green-500",
          textColor: "text-green-400 border-green-500/20 bg-green-950/40"
        };
      }
      return {
        label: "GEMINI ONLINE",
        desc: "Using your custom uploaded Gemini API Key. Direct secure responses!",
        color: "bg-green-500",
        textColor: "text-green-400 border-green-500/20 bg-green-950/40"
      };
    }
    return {
      label: "LOCAL fallback",
      desc: "No custom API key entered. Operating in snarky Tsundere local fallback mode!",
      color: "bg-yellow-500",
      textColor: "text-yellow-400 border-yellow-500/20 bg-yellow-950/40"
    };
  };

  const aiStatus = getAiStatus();

  return (
    <div id="riko-settings-panel" className="bg-gray-950/80 backdrop-blur-md rounded-2xl border border-pink-500/20 p-4 shadow-2xl h-full flex flex-col overflow-hidden relative">
      <div className="flex items-center gap-2 mb-4 pb-2 border-b border-gray-900 z-10">
        <Settings className="h-5 w-5 text-pink-400" />
        <h3 className="text-sm font-bold text-gray-100 font-sans">Settings & Stats Dashboard</h3>
      </div>

      <div className="flex-grow space-y-5 overflow-y-auto max-h-[380px] scrollbar-thin scrollbar-thumb-gray-800 z-10">
        
        {/* ================= STATS / LEVEL SYSTEM ================= */}
        <div className="p-3 bg-gray-900/40 border border-gray-850 rounded-xl space-y-3">
          <div className="flex justify-between items-center">
            <h4 className="text-xs font-bold text-gray-300 flex items-center gap-1.5 font-sans">
              <BarChart2 className="h-4 w-4 text-pink-400" /> Riko's Bond Stats
            </h4>
            <span className="text-[10px] bg-pink-950/80 text-pink-300 border border-pink-500/20 px-2 py-0.5 rounded-full font-bold font-sans">
              Level {stats.level}
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] font-sans">
              <span className="text-gray-400 font-medium">Bond Progress:</span>
              <span className="text-pink-400 font-bold font-mono">{stats.exp} / {expNeeded} EXP</span>
            </div>
            {/* Cute progress bar */}
            <div className="w-full bg-gray-950 h-2 rounded-full overflow-hidden border border-gray-850">
              <div 
                className="bg-gradient-to-r from-pink-500 to-indigo-500 h-full rounded-full transition-all duration-500"
                style={{ width: `${expPercentage}%` }}
              />
            </div>
            <p className="text-[10px] text-gray-500 italic font-sans text-center">
              Current Rank: <span className="text-pink-400 font-semibold">{getRankLabel(stats.level)}</span>
            </p>
          </div>

          {/* Stats Badges */}
          <div className="grid grid-cols-3 gap-2 pt-1">
            <div className="bg-gray-950/60 p-2 rounded-lg border border-gray-850/80 text-center">
              <p className="text-[9px] text-gray-500 font-bold uppercase font-sans">Affection</p>
              <p className="text-xs font-bold text-pink-400 font-mono mt-1 flex items-center justify-center gap-0.5">
                <Heart className="h-3.5 w-3.5 fill-pink-500/20" /> {stats.affection}
              </p>
            </div>
            <div className="bg-gray-950/60 p-2 rounded-lg border border-gray-850/80 text-center">
              <p className="text-[9px] text-gray-500 font-bold uppercase font-sans">Messages</p>
              <p className="text-xs font-bold text-indigo-400 font-mono mt-1">{stats.messagesSent}</p>
            </div>
            <div className="bg-gray-950/60 p-2 rounded-lg border border-gray-850/80 text-center">
              <p className="text-[9px] text-gray-500 font-bold uppercase font-sans">Gifts Sent</p>
              <p className="text-xs font-bold text-amber-400 font-mono mt-1">🎁 {stats.giftsGiven}</p>
            </div>
          </div>
        </div>

        {/* ================= USERNAME SETTING ================= */}
        <div className="space-y-2">
          <label htmlFor="settings-username-input" className="text-xs font-bold text-gray-300 flex items-center gap-1.5 font-sans">
            <User className="h-4 w-4 text-pink-400" /> Your Name
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              id="settings-username-input"
              value={userName}
              onChange={(e) => handleSaveName(e.target.value)}
              placeholder="Senpai"
              className="flex-1 px-3 py-1.5 text-xs bg-gray-900 text-white border border-gray-800 rounded-xl focus:outline-none focus:border-pink-500/40 font-sans font-medium"
            />
          </div>
          <p className="text-[10px] text-gray-500 font-sans leading-relaxed">
            Riko will call you by this name! Feel free to customize it to change the teasing dynamics.
          </p>
        </div>

        {/* ================= AI PROVIDER & KEY SETTINGS ================= */}
        <div className="space-y-3 p-3 bg-gray-900/30 border border-gray-850 rounded-xl">
          <div className="flex items-center justify-between">
            <label htmlFor="settings-api-key-input" className="text-xs font-bold text-gray-300 flex items-center gap-1.5 font-sans">
              <Key className="h-4 w-4 text-pink-400" /> AI Service & Key
            </label>
            <span className={`text-[9px] uppercase px-1.5 py-0.2 rounded font-bold font-mono border ${aiStatus.textColor}`}>
              {aiStatus.label}
            </span>
          </div>

          {/* Provider Selector buttons */}
          <div className="flex gap-1.5 bg-gray-950/60 p-1 rounded-xl border border-gray-850">
            <button
              onClick={() => setAiProvider('gemini')}
              className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer text-center ${
                aiProvider === 'gemini' 
                  ? 'bg-pink-500/20 text-pink-300 border border-pink-500/30 font-extrabold' 
                  : 'text-gray-400 hover:text-gray-200 border border-transparent'
              }`}
            >
              Google Gemini
            </button>
            <button
              onClick={() => setAiProvider('openrouter')}
              className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer text-center ${
                aiProvider === 'openrouter' 
                  ? 'bg-pink-500/20 text-pink-300 border border-pink-500/30 font-extrabold' 
                  : 'text-gray-400 hover:text-gray-200 border border-transparent'
              }`}
            >
              OpenRouter.ai
            </button>
          </div>

          {/* Model Selector (Only if OpenRouter is active) */}
          {aiProvider === 'openrouter' && (
            <div className="space-y-1.5 bg-gray-950/40 p-2 rounded-xl border border-gray-850/50">
              <div className="flex justify-between text-[10px] font-sans text-gray-400">
                <span>Model Selector:</span>
                <span className="text-pink-400 font-bold font-mono">Customizable</span>
              </div>
              <select
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value)}
                className="w-full px-2 py-1 text-xs bg-gray-900 text-gray-100 border border-gray-800 rounded-lg focus:outline-none focus:border-pink-500/40 font-sans cursor-pointer"
              >
                <option value="google/gemini-2.5-flash">Gemini 2.5 Flash (Fast/Recommended)</option>
                <option value="google/gemini-2.5-pro">Gemini 2.5 Pro (Extremely Smart)</option>
                <option value="deepseek/deepseek-chat">DeepSeek V3 (DeepSeek Chat)</option>
                <option value="meta-llama/llama-3.3-70b-instruct">Llama 3.3 70B (High Quality)</option>
                <option value="mistralai/mistral-7b-instruct:free">Mistral 7B (Free)</option>
                <option value="meta-llama/llama-3-8b-instruct:free">Llama 3 8B (Free)</option>
                <option value="custom">-- Custom Model ID --</option>
              </select>

              {/* Allow typing custom model ID if 'custom' is selected or manually typed */}
              {(!["google/gemini-2.5-flash", "google/gemini-2.5-pro", "deepseek/deepseek-chat", "meta-llama/llama-3.3-70b-instruct", "mistralai/mistral-7b-instruct:free", "meta-llama/llama-3-8b-instruct:free"].includes(aiModel) || aiModel === "custom") && (
                <input
                  type="text"
                  value={aiModel === "custom" ? "" : aiModel}
                  onChange={(e) => setAiModel(e.target.value || "custom")}
                  placeholder="e.g., anthropic/claude-3-opus"
                  className="w-full px-2.5 py-1 text-[11px] bg-gray-900 text-white border border-gray-850 rounded-lg focus:outline-none focus:border-pink-500/40 font-mono"
                />
              )}
            </div>
          )}

          <div className="relative">
            <input
              type={showApiKey ? "text" : "password"}
              id="settings-api-key-input"
              value={userApiKey}
              onChange={(e) => handleApiKeyChange(e.target.value)}
              placeholder={aiProvider === 'gemini' ? "AI Studio Gemini Key (AI-powered chats)" : "OpenRouter API Key (sk-or-...)"}
              className="w-full pl-3 pr-10 py-1.5 text-xs bg-gray-950 text-white border border-gray-850 rounded-xl focus:outline-none focus:border-pink-500/40 font-mono"
            />
            <button
              type="button"
              id="btn-toggle-apikey-mask"
              onClick={() => setShowApiKey(!showApiKey)}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300 p-1 cursor-pointer"
            >
              {showApiKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
          </div>
          
          <p className="text-[10px] text-gray-500 font-sans leading-relaxed">
            {aiStatus.desc} {aiProvider === 'gemini' ? (
              <>Get a free API key instantly at <a href="https://aistudio.google.com" target="_blank" rel="noreferrer" className="text-pink-400 underline hover:text-pink-300">Google AI Studio</a>!</>
            ) : (
              <>Get an API key at <a href="https://openrouter.ai" target="_blank" rel="noreferrer" className="text-pink-400 underline hover:text-pink-300">OpenRouter.ai</a> for multiple model choices!</>
            )} Your key is stored locally in your browser and never exposed.
          </p>
        </div>

        {/* ================= SETTINGS QUICK TOGGLES ================= */}
        <div className="p-3 bg-gray-900/40 border border-gray-850 rounded-xl space-y-2">
          <h4 className="text-xs font-bold text-gray-300 flex items-center gap-1.5 font-sans">
            <Server className="h-4 w-4 text-pink-400" /> Engine Settings & Toggles
          </h4>

          <div className="flex flex-col gap-1 py-1 border-b border-gray-950/60 text-xs font-sans">
            <div className="flex items-center justify-between">
              <span className="text-gray-400">Speech Synthesis Output:</span>
              <button
                id="btn-toggle-speech-settings"
                onClick={() => setVoiceEnabled(!voiceEnabled)}
                className={`text-[10px] px-2.5 py-1 rounded-md border font-bold transition-all cursor-pointer ${
                  voiceEnabled 
                    ? 'bg-pink-500/15 text-pink-400 border-pink-500/30' 
                    : 'bg-gray-950 text-gray-500 border-gray-850'
                }`}
              >
                {voiceEnabled ? "ENABLED" : "MUTED"}
              </button>
            </div>
            {voiceEnabled && userApiKey && userApiKey.trim() !== "" && userApiKey !== "MY_GEMINI_API_KEY" && (
              <p className="text-[10px] text-pink-400/80 leading-normal mt-0.5">
                ✨ Custom API key linked. Beautiful, high-quality <b>AI voice files (.wav)</b> are generated automatically using Gemini TTS!
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2 py-1.5 border-b border-gray-950/60 text-xs font-sans">
            <div className="flex items-center justify-between">
              <span className="text-gray-400">Voice Generation Engine:</span>
              <div className="flex gap-1 bg-gray-950 p-0.5 rounded-lg border border-gray-850">
                <button
                  type="button"
                  onClick={() => setVoiceEngine('prebuilt')}
                  className={`text-[9px] px-2 py-1 rounded-md font-bold transition-all cursor-pointer uppercase ${
                    voiceEngine === 'prebuilt'
                      ? 'bg-pink-500/15 text-pink-400 border border-pink-500/20'
                      : 'text-gray-500 hover:text-gray-300'
                  }`}
                >
                  Option A: Prebuilt (Kore)
                </button>
                <button
                  type="button"
                  onClick={() => setVoiceEngine('cloned')}
                  className={`text-[9px] px-2 py-1 rounded-md font-bold transition-all cursor-pointer uppercase flex items-center gap-1 ${
                    voiceEngine === 'cloned'
                      ? 'bg-gradient-to-r from-pink-500/15 to-indigo-500/15 text-pink-300 border border-pink-500/20 shadow-md'
                      : 'text-gray-500 hover:text-gray-300'
                  }`}
                >
                  ✨ Option B: Cloned (.wav)
                </button>
              </div>
            </div>
            {voiceEngine === 'cloned' ? (
              <p className="text-[10px] text-pink-300 leading-normal bg-pink-950/20 border border-pink-500/10 p-2 rounded-lg mt-0.5 font-sans">
                🌸 <b>Voice Cloning Active!</b> Real-time vocoder filter is blending her voice output with your custom uploaded <code>assets/.aistudio/main_sample.wav</code> reference file! Her vocal tone matches your reference file!
              </p>
            ) : (
              <p className="text-[10px] text-gray-500 leading-normal mt-0.5 font-sans">
                Standard anime voice generation model using Gemini prebuilt configuration.
              </p>
            )}
          </div>

          <div className="flex items-center justify-between py-1 text-xs font-sans">
            <span className="text-gray-400">Animate Custom VRM Status:</span>
            <span className={`text-[10px] px-2.5 py-1 rounded-md border font-bold ${
              isVrmLoaded 
                ? 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30' 
                : 'bg-pink-500/15 text-pink-400 border-pink-500/30'
            }`}>
              {isVrmLoaded ? "CUSTOM VRM ACTIVE" : "PROCEDURAL RIKO ACTIVE"}
            </span>
          </div>

          {/* ================= CLONED VOICE UPLOAD & INTERACTION ================= */}
          <div className="pt-2 mt-2 border-t border-gray-900 space-y-3 font-sans">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold text-gray-300 flex items-center gap-1">
                <Upload className="h-3.5 w-3.5 text-pink-400" /> Upload Cloned Voice (.wav)
              </label>
              {isUploading && (
                <span className="text-[9px] text-pink-400 animate-pulse font-mono">patterns locking...</span>
              )}
            </div>

            <div className="flex flex-col gap-2 p-3 bg-gray-950/80 border border-gray-850 rounded-xl relative overflow-hidden">
              <p className="text-[9.5px] text-gray-400 leading-normal">
                Upload a 5-15s clear speech sample of the voice you want her to sound like. She will inherit its vocal qualities.
              </p>

              <div className="flex items-center gap-2">
                <input
                  type="file"
                  id="voice-sample-uploader"
                  accept=".wav,audio/wav"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <label
                  htmlFor="voice-sample-uploader"
                  className="flex-1 py-1.5 px-3 bg-pink-500/10 hover:bg-pink-500/20 border border-pink-500/20 text-pink-400 text-[10px] font-extrabold uppercase rounded-lg text-center cursor-pointer transition-all duration-200 flex items-center justify-center gap-1.5"
                >
                  <Upload className="h-3 w-3" /> Select Voice Sample (.wav)
                </label>
              </div>

              {uploadMessage && (
                <div className="text-[9.5px] p-2 rounded bg-gray-900 border border-pink-500/10 text-pink-300 leading-relaxed font-sans">
                  {uploadMessage}
                </div>
              )}
            </div>

            {/* ElevenLabs Advanced Vocal Engine */}
            <div className="p-3 bg-gray-950/40 border border-gray-900 rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-extrabold text-gray-400 flex items-center gap-1">
                  👑 ElevenLabs Premium AI Cloning (Optional)
                </span>
                {elevenLabsVoiceId && (
                  <span className="text-[8px] bg-green-950 text-green-400 border border-green-500/20 px-1.5 py-0.2 rounded font-mono font-bold uppercase">
                    API Connected
                  </span>
                )}
              </div>
              <input
                type="password"
                value={elevenLabsKey}
                onChange={(e) => {
                  setElevenLabsKey(e.target.value);
                  localStorage.setItem("riko_elevenlabs_key", e.target.value);
                }}
                placeholder="ElevenLabs API Key"
                className="w-full px-2.5 py-1 text-[10px] bg-gray-900 text-white border border-gray-850 rounded-lg focus:outline-none focus:border-pink-500/40 font-mono"
              />
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={handleCreateElevenLabsVoice}
                  disabled={!elevenLabsKey || isUploading}
                  className="flex-1 py-1 px-2 bg-gradient-to-r from-pink-500/20 to-indigo-500/20 hover:from-pink-500/30 hover:to-indigo-500/30 border border-pink-500/30 disabled:opacity-40 disabled:pointer-events-none text-white text-[9px] font-extrabold rounded-md uppercase cursor-pointer transition-all flex items-center justify-center gap-1"
                >
                  Generate Cloned Voice ID
                </button>
                {elevenLabsVoiceId && (
                  <button
                    type="button"
                    onClick={() => {
                      setElevenLabsVoiceId("");
                      localStorage.removeItem("riko_elevenlabs_voice_id");
                      setUploadMessage("ElevenLabs voice reference reset.");
                    }}
                    className="py-1 px-2 bg-gray-900 hover:bg-gray-800 border border-gray-850 text-gray-400 hover:text-gray-200 text-[9px] font-extrabold rounded-md uppercase cursor-pointer transition-all"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
