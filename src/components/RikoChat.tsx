import React, { useState, useRef, useEffect } from 'react';
import { Message, Stats, Mood } from '../types';
import { Send, Mic, MicOff, Volume2, VolumeX, Sparkles, Gift, Heart, SendHorizontal, Brain, Play, Pause, Download } from 'lucide-react';

interface RikoChatProps {
  messages: Message[];
  onSendMessage: (text: string) => void;
  isSpeaking: boolean;
  setIsSpeaking: (speaking: boolean) => void;
  voiceEnabled: boolean;
  setVoiceEnabled: (enabled: boolean) => void;
  stats: Stats;
  onGiftItem: (item: string) => void;
  userName: string;
  highThinking: boolean;
  setHighThinking: (enabled: boolean) => void;
}

export default function RikoChat({
  messages,
  onSendMessage,
  isSpeaking,
  setIsSpeaking,
  voiceEnabled,
  setVoiceEnabled,
  stats,
  onGiftItem,
  userName,
  highThinking,
  setHighThinking
}: RikoChatProps) {
  const [input, setInput] = useState("");
  const [isListening, setIsListening] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const [showGiftSelector, setShowGiftSelector] = useState(false);
  const [activePlayUrl, setActivePlayUrl] = useState<string | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);

  const playVoice = (url: string) => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      if (activePlayUrl === url) {
        setActivePlayUrl(null);
        activeAudioRef.current = null;
        return;
      }
    }

    const audio = new Audio(url);
    activeAudioRef.current = audio;
    setActivePlayUrl(url);

    audio.onended = () => {
      setActivePlayUrl(null);
      activeAudioRef.current = null;
    };

    audio.onerror = () => {
      setActivePlayUrl(null);
      activeAudioRef.current = null;
    };

    audio.play().catch(err => {
      console.error("Playback failed:", err);
      setActivePlayUrl(null);
    });
  };

  // Clean up audio on unmount
  useEffect(() => {
    return () => {
      if (activeAudioRef.current) {
        activeAudioRef.current.pause();
      }
    };
  }, []);

  // Auto-scroll to bottom of chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Handle Speech Recognition (Web Speech API)
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = 'en-US';

      rec.onstart = () => {
        setIsListening(true);
      };

      rec.onresult = (event: any) => {
        const resultText = event.results[0][0].transcript;
        if (resultText && resultText.trim() !== '') {
          onSendMessage(resultText);
        }
      };

      rec.onerror = (e: any) => {
        console.error("Speech recognition error:", e);
        setIsListening(false);
      };

      rec.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = rec;
    }
  }, [onSendMessage]);

  const toggleListening = () => {
    if (!recognitionRef.current) {
      alert("Speech recognition is not supported in this browser. Try Chrome, Edge, or Safari!");
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
    } else {
      try {
        recognitionRef.current.start();
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    onSendMessage(input);
    setInput("");
  };

  // Gift options with sweet stats additions
  const gifts = [
    { name: '🍬 Strawberry Candy', key: 'candy', exp: 10, affection: 5, desc: 'Sweet treats make Riko happy!' },
    { name: '🥤 Ramune Soda', key: 'ramune', exp: 20, affection: 12, desc: 'Fizzy Japanese soda, super refreshing!' },
    { name: '🍩 Matcha Donut', key: 'donut', exp: 35, affection: 18, desc: 'Premium green tea flavor. She might blush!' },
    { name: '🧸 Cute Teddy Bear', key: 'teddy', exp: 60, affection: 35, desc: 'Perfect companion gift for your anime waifu!' }
  ];

  return (
    <div id="riko-chat-interface" className="flex flex-col h-full bg-gray-950/80 backdrop-blur-md rounded-2xl border border-pink-500/20 shadow-2xl overflow-hidden relative">
      {/* Soft overlay gradients */}
      <div className="absolute top-0 right-0 w-32 h-32 bg-pink-500/5 rounded-full blur-2xl pointer-events-none" />
      <div className="absolute bottom-12 left-0 w-32 h-32 bg-indigo-500/5 rounded-full blur-2xl pointer-events-none" />

      {/* Header Info */}
      <div className="p-4 border-b border-gray-900 bg-gray-950/50 flex items-center justify-between z-10">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="w-10 h-10 rounded-full bg-pink-500/20 flex items-center justify-center border border-pink-500/30 shadow-inner">
              <span className="text-xl">🏯</span>
            </div>
            <div className="absolute -bottom-1 -right-1 bg-pink-500 text-[9px] font-bold px-1 py-0.5 rounded-full text-white flex items-center gap-0.5">
              <Heart className="h-2 w-2 fill-white" />
              <span>{stats.level}</span>
            </div>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-gray-100 flex items-center gap-1.5 font-sans">
              Riko AI
              <span className="text-[10px] bg-pink-950 text-pink-400 font-mono border border-pink-500/20 px-1.5 py-0.2 rounded font-bold uppercase">
                Tsundere
              </span>
            </h3>
            <p className="text-[11px] text-gray-400 font-sans">
              Affection: <span className="text-pink-400 font-bold font-mono">{stats.affection} pts</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* High Thinking Mode Toggle */}
          <button
            id="btn-toggle-thinking"
            onClick={() => setHighThinking(!highThinking)}
            className={`p-2 rounded-xl border transition-all cursor-pointer flex items-center gap-1.5 text-[11px] font-bold ${
              highThinking 
                ? 'bg-purple-500/20 text-purple-400 border-purple-500/40 shadow-md shadow-purple-950/20' 
                : 'bg-gray-900 text-gray-500 border-gray-800 hover:text-gray-300'
            }`}
            title={highThinking ? "High Thinking Mode Active (Gemini 3.1 Pro)" : "Standard Thinking (Gemini 2.5 Flash)"}
          >
            <Brain className={`h-4 w-4 ${highThinking ? 'animate-pulse' : ''}`} />
            <span>{highThinking ? "Deep Think" : "Standard"}</span>
          </button>

          {/* TTS voice toggler */}
          <button
            id="btn-toggle-voice"
            onClick={() => setVoiceEnabled(!voiceEnabled)}
            className={`p-2 rounded-xl border transition-all cursor-pointer ${
              voiceEnabled 
                ? 'bg-pink-500/15 text-pink-400 border-pink-500/30 shadow-md shadow-pink-950/20' 
                : 'bg-gray-900 text-gray-500 border-gray-800 hover:text-gray-300'
            }`}
            title={voiceEnabled ? "Voice Output Active" : "Voice Output Muted"}
          >
            {voiceEnabled ? <Volume2 className="h-4.5 w-4.5" /> : <VolumeX className="h-4.5 w-4.5" />}
          </button>
        </div>
      </div>

      {/* Message Area */}
      <div id="chat-messages-scroll-area" className="flex-1 p-4 overflow-y-auto space-y-4 min-h-[250px] z-10 scrollbar-thin scrollbar-thumb-gray-800">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-pink-950/40 flex items-center justify-center border border-pink-500/20 text-pink-400 animate-pulse">
              <Heart className="h-6 w-6" />
            </div>
            <p className="text-xs text-gray-400 font-sans max-w-xs">
              Say hello to Riko! She's currently feeling a bit tsundere. Ask her anything or tease her to see her expressions change!
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col max-w-[85%] ${
                msg.role === 'user' ? 'ml-auto items-end' : 'mr-auto items-start'
              }`}
            >
              <div className="flex items-center gap-1.5 mb-1 text-[10px] font-mono text-gray-500 px-1">
                <span className="font-sans font-semibold">
                  {msg.role === 'user' ? (userName || 'Senpai') : 'Riko'}
                </span>
                <span>•</span>
                <span>{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              <div
                className={`p-3 rounded-2xl shadow-md text-sm leading-relaxed font-sans border ${
                  msg.role === 'user'
                    ? 'bg-indigo-600 border-indigo-500 text-white rounded-tr-none'
                    : 'bg-gray-900 border-gray-800 text-gray-100 rounded-tl-none'
                }`}
              >
                {/* Parse out expression tags if shown in chat, or just show text cleanly */}
                {msg.text.replace(/\[expression:[a-z]+\]\s*/i, "")}
              </div>
              {msg.role === 'model' && msg.audioUrl && (
                <div className="mt-1.5 flex items-center gap-2.5 px-2.5 py-1 bg-gray-950/80 rounded-lg border border-gray-800/60 text-[11px] font-mono shadow-inner animate-in fade-in duration-200">
                  <button
                    type="button"
                    onClick={() => playVoice(msg.audioUrl!)}
                    className="text-pink-400 hover:text-pink-300 transition-colors flex items-center gap-1 cursor-pointer font-sans font-medium"
                  >
                    {activePlayUrl === msg.audioUrl ? (
                      <>
                        <Pause className="h-3 w-3 fill-pink-400" />
                        <span>Pause Voice</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3 fill-pink-400/20" />
                        <span>Play Voice (.wav)</span>
                      </>
                    )}
                  </button>
                  <span className="text-gray-800">|</span>
                  <a
                    href={msg.audioUrl}
                    download={`riko_voice_${msg.id}.wav`}
                    className="text-gray-400 hover:text-gray-200 transition-colors flex items-center gap-1 font-sans font-medium"
                  >
                    <Download className="h-3 w-3" />
                    <span>Download</span>
                  </a>
                </div>
              )}
            </div>
          ))
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Gift Quick Actions panel */}
      {showGiftSelector && (
        <div className="absolute bottom-20 left-4 right-4 bg-gray-900 border border-pink-500/30 rounded-xl p-3 shadow-xl z-20 animate-in fade-in slide-in-from-bottom-2 duration-150">
          <div className="flex justify-between items-center mb-2">
            <h4 className="text-xs font-bold text-pink-300 flex items-center gap-1 font-sans">
              <Gift className="h-3.5 w-3.5" /> Gift Something to Riko
            </h4>
            <button 
              id="btn-close-gifts"
              onClick={() => setShowGiftSelector(false)} 
              className="text-[10px] text-gray-400 hover:text-white px-2 py-0.5 rounded bg-gray-800 border border-gray-700 cursor-pointer"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {gifts.map((g) => (
              <button
                key={g.key}
                id={`btn-gift-${g.key}`}
                onClick={() => {
                  onGiftItem(g.key);
                  setShowGiftSelector(false);
                }}
                className="flex flex-col text-left p-2 rounded-lg bg-gray-950 border border-gray-800 hover:border-pink-500/30 hover:bg-pink-950/10 transition-all cursor-pointer group"
              >
                <span className="text-xs font-bold text-gray-200 group-hover:text-pink-300 font-sans">{g.name}</span>
                <span className="text-[9px] text-gray-500 leading-normal font-sans mt-0.5">{g.desc}</span>
                <span className="text-[9px] text-pink-400 font-bold font-sans mt-1">+{g.affection} Affection</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input Box Footer */}
      <form onSubmit={handleSend} className="p-3 border-t border-gray-900 bg-gray-950/60 flex items-center gap-2 z-10">
        {/* Gift Button */}
        <button
          type="button"
          id="btn-toggle-gifts"
          onClick={() => setShowGiftSelector(!showGiftSelector)}
          className={`p-2.5 rounded-xl border transition-all cursor-pointer hover:scale-105 active:scale-95 ${
            showGiftSelector 
              ? 'bg-pink-500/20 border-pink-500/40 text-pink-400' 
              : 'bg-gray-900 border-gray-800 text-pink-400 hover:bg-gray-800/80 hover:border-gray-700'
          }`}
          title="Give Riko a Gift"
        >
          <Gift className="h-4.5 w-4.5" />
        </button>

        {/* Speech-to-text Microphone */}
        <button
          type="button"
          id="btn-toggle-mic"
          onClick={toggleListening}
          className={`p-2.5 rounded-xl border transition-all cursor-pointer hover:scale-105 active:scale-95 ${
            isListening 
              ? 'bg-red-500/20 border-red-500/40 text-red-400 animate-pulse' 
              : 'bg-gray-900 border-gray-800 text-gray-400 hover:bg-gray-800/80 hover:border-gray-700'
          }`}
          title={isListening ? "Listening... Speak now!" : "Talk with Voice"}
        >
          {isListening ? <MicOff className="h-4.5 w-4.5" /> : <Mic className="h-4.5 w-4.5" />}
        </button>

        <input
          type="text"
          id="chat-text-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={isListening ? "Listening..." : "Message Riko..."}
          disabled={isListening}
          className="flex-1 px-3 py-2 text-sm bg-gray-900/60 text-white rounded-xl border border-gray-800/80 focus:outline-none focus:border-pink-500/40 placeholder-gray-500 font-sans"
        />

        <button
          type="submit"
          id="btn-submit-message"
          disabled={!input.trim()}
          className="p-2.5 rounded-xl bg-pink-600 hover:bg-pink-500 border border-pink-500/20 text-white font-medium transition-all hover:scale-105 active:scale-95 disabled:opacity-50 disabled:hover:scale-100 cursor-pointer shadow-lg shadow-pink-900/20"
        >
          <SendHorizontal className="h-4.5 w-4.5" />
        </button>
      </form>
    </div>
  );
}
