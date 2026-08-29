import React, { useState, useEffect, useRef } from 'react';
import { Task, Note, Reminder } from '../types';
import { 
  CheckSquare, 
  Square, 
  Trash2, 
  Plus, 
  Calendar, 
  FileText, 
  Bell, 
  AlertCircle, 
  CheckCircle2, 
  Clock,
  Brain,
  Sparkles,
  Volume2,
  Play,
  Pause,
  RotateCcw,
  VolumeX
} from 'lucide-react';

interface RikoOrganizerProps {
  tasks: Task[];
  setTasks: React.Dispatch<React.SetStateAction<Task[]>>;
  notes: Note[];
  setNotes: React.Dispatch<React.SetStateAction<Note[]>>;
  reminders: Reminder[];
  setReminders: React.Dispatch<React.SetStateAction<Reminder[]>>;
  isPomodoroActive: boolean;
  setIsPomodoroActive: (active: boolean) => void;
  organizerTab: 'tasks' | 'notes' | 'reminders' | 'pomodoro';
  setOrganizerTab: (tab: 'tasks' | 'notes' | 'reminders' | 'pomodoro') => void;
  onCompleteFocusSession: () => void;
  userApiKey: string;
  aiProvider: string;
  aiModel: string;
  highThinking: boolean;
}

export default function RikoOrganizer({
  tasks,
  setTasks,
  notes,
  setNotes,
  reminders,
  setReminders,
  isPomodoroActive,
  setIsPomodoroActive,
  organizerTab,
  setOrganizerTab,
  onCompleteFocusSession,
  userApiKey,
  aiProvider,
  aiModel,
  highThinking
}: RikoOrganizerProps) {
  const activeTab = organizerTab;
  const setActiveTab = setOrganizerTab;

  // --- Tasks State ---
  const [taskTitle, setTaskTitle] = useState("");
  const [taskPriority, setTaskPriority] = useState<'high' | 'medium' | 'low'>('medium');
  const [splittingTaskId, setSplittingTaskId] = useState<string | null>(null);

  // --- Pomodoro State ---
  const [minutes, setMinutes] = useState(25);
  const [seconds, setSeconds] = useState(0);
  const [timerMode, setTimerMode] = useState<'focus' | 'break'>('focus');
  const [isTicking, setIsTicking] = useState(false);
  const [soundSelection, setSoundSelection] = useState<'none' | 'lofi' | 'rain' | 'whitenoise'>('none');

  // Sync isPomodoroActive to global state
  useEffect(() => {
    setIsPomodoroActive(isTicking && timerMode === 'focus');
  }, [isTicking, timerMode]);

  // Pomodoro timer ticking loop
  useEffect(() => {
    let intervalId: any = null;
    if (isTicking) {
      intervalId = setInterval(() => {
        if (seconds > 0) {
          setSeconds(prev => prev - 1);
        } else if (minutes > 0) {
          setMinutes(prev => prev - 1);
          setSeconds(59);
        } else {
          // Timer finished!
          clearInterval(intervalId);
          setIsTicking(false);
          
          if (timerMode === 'focus') {
            onCompleteFocusSession();
            setTimerMode('break');
            setMinutes(5);
            setSeconds(0);
          } else {
            setTimerMode('focus');
            setMinutes(25);
            setSeconds(0);
          }
        }
      }, 1000);
    }
    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [isTicking, minutes, seconds, timerMode]);

  // Web Audio Synth ambient soundscapes
  const audioCtxRef = useRef<AudioContext | null>(null);
  const soundNodesRef = useRef<{
    source?: AudioWorkletNode | ScriptProcessorNode | OscillatorNode | any;
    filter?: BiquadFilterNode;
    gain?: GainNode;
    oscillators?: OscillatorNode[];
    lofiInterval?: any;
  }>({});

  const startSynthSound = () => {
    stopSynthSound();
    if (soundSelection === 'none') return;

    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.12, ctx.currentTime);
      masterGain.connect(ctx.destination);

      if (soundSelection === 'whitenoise' || soundSelection === 'rain') {
        const bufferSize = 2 * ctx.sampleRate;
        const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        let lastOut = 0.0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          output[i] = (lastOut + (0.02 * white)) / 1.02;
          lastOut = output[i];
          output[i] *= 3.5;
        }

        const noiseSource = ctx.createBufferSource();
        noiseSource.buffer = noiseBuffer;
        noiseSource.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        
        if (soundSelection === 'rain') {
          filter.frequency.setValueAtTime(650, ctx.currentTime);
          
          const lfo = ctx.createOscillator();
          lfo.frequency.setValueAtTime(0.15, ctx.currentTime);
          const lfoGain = ctx.createGain();
          lfoGain.gain.setValueAtTime(200, ctx.currentTime);
          
          lfo.connect(lfoGain);
          lfoGain.connect(filter.frequency);
          lfo.start();
          
          soundNodesRef.current.oscillators = [lfo];
        } else {
          filter.frequency.setValueAtTime(300, ctx.currentTime);
        }

        noiseSource.connect(filter);
        filter.connect(masterGain);
        noiseSource.start();

        soundNodesRef.current.source = noiseSource;
        soundNodesRef.current.filter = filter;
        soundNodesRef.current.gain = masterGain;

      } else if (soundSelection === 'lofi') {
        const chords = [
          [261.63, 329.63, 392.00, 493.88], // Cmaj7
          [220.00, 293.66, 349.23, 440.00], // Dm7
          [349.23, 440.00, 523.25, 659.25], // Fmaj7
          [293.66, 392.00, 440.00, 587.33]  // G6
        ];

        let chordIdx = 0;
        const playLofiChord = () => {
          if (ctx.state === 'closed') return;
          const chord = chords[chordIdx];
          chordIdx = (chordIdx + 1) % chords.length;

          const now = ctx.currentTime;
          const chordOscs: OscillatorNode[] = [];
          
          const chordGain = ctx.createGain();
          chordGain.gain.setValueAtTime(0, now);
          chordGain.gain.linearRampToValueAtTime(0.06, now + 1.5);
          chordGain.gain.setValueAtTime(0.06, now + 3.0);
          chordGain.gain.exponentialRampToValueAtTime(0.001, now + 4.8);
          
          const chordFilter = ctx.createBiquadFilter();
          chordFilter.type = 'lowpass';
          chordFilter.frequency.setValueAtTime(400, now);

          chord.forEach(freq => {
            const osc = ctx.createOscillator();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, now);
            osc.connect(chordFilter);
            osc.start(now);
            osc.stop(now + 4.9);
            chordOscs.push(osc);
          });

          chordFilter.connect(chordGain);
          chordGain.connect(masterGain);
        };

        playLofiChord();
        const intervalId = setInterval(playLofiChord, 5000);
        soundNodesRef.current.lofiInterval = intervalId;
        soundNodesRef.current.gain = masterGain;
      }
    } catch (err) {
      console.error("Failed to start Web Audio synth:", err);
    }
  };

  const stopSynthSound = () => {
    if (soundNodesRef.current.lofiInterval) {
      clearInterval(soundNodesRef.current.lofiInterval);
    }
    if (soundNodesRef.current.source) {
      try { soundNodesRef.current.source.stop(); } catch(e){}
    }
    if (soundNodesRef.current.oscillators) {
      soundNodesRef.current.oscillators.forEach(osc => {
        try { osc.stop(); } catch(e){}
      });
    }
    if (audioCtxRef.current) {
      try { audioCtxRef.current.close(); } catch(e){}
    }
    soundNodesRef.current = {};
    audioCtxRef.current = null;
  };

  useEffect(() => {
    if (isTicking && soundSelection !== 'none') {
      startSynthSound();
    } else {
      stopSynthSound();
    }
    return () => stopSynthSound();
  }, [soundSelection, isTicking]);

  // --- Task Splitting API ---
  const handleSplitTask = async (taskId: string, title: string) => {
    setSplittingTaskId(taskId);
    try {
      const response = await fetch('/api/tasks/split', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          title,
          userApiKey,
          aiProvider,
          aiModel,
          highThinking
        })
      });
      const data = await response.json();
      if (data.subtasks && data.subtasks.length === 4) {
        const subtasksMapped = data.subtasks.map((stTitle: string, index: number) => ({
          id: `${taskId}-sub-${index}`,
          title: stTitle,
          completed: false
        }));

        setTasks(prev => prev.map(t => t.id === taskId ? {
          ...t,
          subtasks: subtasksMapped,
          peptalk: data.peptalk
        } : t));
      }
    } catch (err) {
      console.error("Error splitting task with Riko:", err);
    } finally {
      setSplittingTaskId(null);
    }
  };

  const toggleSubtask = (taskId: string, subtaskId: string) => {
    setTasks(prev => prev.map(t => {
      if (t.id === taskId && t.subtasks) {
        const updatedSub = t.subtasks.map(st => st.id === subtaskId ? { ...st, completed: !st.completed } : st);
        const allCompleted = updatedSub.every(st => st.completed);
        return {
          ...t,
          subtasks: updatedSub,
          completed: allCompleted ? true : t.completed
        };
      }
      return t;
    }));
  };

  // --- Notes State ---
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [selectedNote, setSelectedNote] = useState<Note | null>(null);

  // --- Reminders State ---
  const [reminderText, setReminderText] = useState("");
  const [reminderDateTime, setReminderDateTime] = useState("");

  const [currentTime, setCurrentTime] = useState(new Date());

  // Keep a running clock to detect overdue reminders in real-time
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 10000); // update every 10 seconds
    return () => clearInterval(timer);
  }, []);

  // --- Task Operations ---
  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;

    const newTask: Task = {
      id: Math.random().toString(36).substr(2, 9),
      title: taskTitle.trim(),
      priority: taskPriority,
      completed: false,
      createdAt: new Date().toISOString()
    };

    setTasks(prev => [newTask, ...prev]);
    setTaskTitle("");
  };

  const toggleTask = (id: string) => {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, completed: !t.completed } : t));
  };

  const deleteTask = (id: string) => {
    setTasks(prev => prev.filter(t => t.id !== id));
  };

  // --- Note Operations ---
  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim()) return;

    const newNote: Note = {
      id: Math.random().toString(36).substr(2, 9),
      title: noteTitle.trim(),
      content: noteContent.trim(),
      updatedAt: new Date().toISOString()
    };

    setNotes(prev => [newNote, ...prev]);
    setNoteTitle("");
    setNoteContent("");
  };

  const deleteNote = (id: string, event: React.MouseEvent) => {
    event.stopPropagation();
    setNotes(prev => prev.filter(n => n.id !== id));
    if (selectedNote?.id === id) {
      setSelectedNote(null);
    }
  };

  // --- Reminder Operations ---
  const handleAddReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reminderText.trim() || !reminderDateTime) return;

    const newReminder: Reminder = {
      id: Math.random().toString(36).substr(2, 9),
      text: reminderText.trim(),
      dateTime: reminderDateTime,
      completed: false
    };

    setReminders(prev => [newReminder, ...prev].sort((a, b) => new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime()));
    setReminderText("");
    setReminderDateTime("");
  };

  const toggleReminder = (id: string) => {
    setReminders(prev => prev.map(r => r.id === id ? { ...r, completed: !r.completed } : r));
  };

  const deleteReminder = (id: string) => {
    setReminders(prev => prev.filter(r => r.id !== id));
  };

  // Check if a reminder is overdue
  const isOverdue = (dateTimeStr: string) => {
    return new Date(dateTimeStr).getTime() < currentTime.getTime();
  };

  return (
    <div id="riko-organizer-panel" className="bg-gray-950/80 backdrop-blur-md rounded-2xl border border-pink-500/20 p-4 shadow-2xl h-full flex flex-col overflow-hidden relative">
      {/* Tab Switchers */}
      <div className="flex bg-gray-900/60 p-1 rounded-xl gap-1 mb-4 border border-gray-800">
        <button
          id="btn-tab-tasks"
          onClick={() => setActiveTab('tasks')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer font-sans ${
            activeTab === 'tasks' 
              ? 'bg-pink-600 text-white shadow-md' 
              : 'text-gray-400 hover:text-gray-200 hover:bg-gray-850'
          }`}
        >
          <CheckSquare className="h-4 w-4" />
          <span>Tasks</span>
          {tasks.filter(t => !t.completed).length > 0 && (
            <span className="bg-pink-950 text-pink-300 text-[10px] font-bold font-mono px-1.5 py-0.2 rounded-full border border-pink-500/20">
              {tasks.filter(t => !t.completed).length}
            </span>
          )}
        </button>
        <button
          id="btn-tab-notes"
          onClick={() => setActiveTab('notes')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer font-sans ${
            activeTab === 'notes' 
              ? 'bg-pink-600 text-white shadow-md' 
              : 'text-gray-400 hover:text-gray-200 hover:bg-gray-850'
          }`}
        >
          <FileText className="h-4 w-4" />
          <span>Notes</span>
        </button>
        <button
          id="btn-tab-reminders"
          onClick={() => setActiveTab('reminders')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer font-sans ${
            activeTab === 'reminders' 
              ? 'bg-pink-600 text-white shadow-md' 
              : 'text-gray-400 hover:text-gray-200 hover:bg-gray-850'
          }`}
        >
          <Bell className="h-4 w-4" />
          <span>Reminders</span>
          {reminders.filter(r => !r.completed && isOverdue(r.dateTime)).length > 0 && (
            <span className="bg-red-950 text-red-400 text-[10px] font-bold font-mono px-1.5 py-0.2 rounded-full border border-red-500/20 animate-pulse">
              !
            </span>
          )}
        </button>
        <button
          id="btn-tab-pomodoro"
          onClick={() => setActiveTab('pomodoro')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer font-sans ${
            activeTab === 'pomodoro' 
              ? 'bg-pink-600 text-white shadow-md' 
              : 'text-gray-400 hover:text-gray-200 hover:bg-gray-850'
          }`}
        >
          <Clock className="h-4 w-4" />
          <span>Timer</span>
          {isPomodoroActive && (
            <span className="bg-red-500 text-white text-[10px] font-bold font-mono px-1.5 py-0.2 rounded-full border border-red-500/20 animate-pulse">
              LIVE
            </span>
          )}
        </button>
      </div>

      {/* Tab Contents */}
      <div className="flex-grow overflow-y-auto max-h-[380px] scrollbar-thin scrollbar-thumb-gray-800">
        
        {/* ==================== TASKS TAB ==================== */}
        {activeTab === 'tasks' && (
          <div className="space-y-4">
            <form onSubmit={handleAddTask} className="flex gap-2">
              <input
                type="text"
                id="task-title-input"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Riko demands what tasks, Senpai?"
                className="flex-1 px-3 py-1.5 text-xs bg-gray-900/60 text-white border border-gray-800/80 rounded-xl focus:outline-none focus:border-pink-500/40 font-sans"
              />
              <select
                id="task-priority-selector"
                value={taskPriority}
                onChange={(e: any) => setTaskPriority(e.target.value)}
                className="px-2 py-1.5 text-xs bg-gray-900 text-gray-300 border border-gray-800/80 rounded-xl focus:outline-none focus:border-pink-500/40 font-sans font-medium"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
              <button
                type="submit"
                id="btn-add-task"
                disabled={!taskTitle.trim()}
                className="p-1.5 rounded-xl bg-pink-600 hover:bg-pink-500 border border-pink-500/20 text-white cursor-pointer active:scale-95 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
              </button>
            </form>

            <div className="space-y-2">
              {tasks.length === 0 ? (
                <p className="text-xs text-gray-500 text-center py-6 font-sans">No tasks yet. Don't be lazy, Senpai!</p>
              ) : (
                tasks.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-col gap-2 p-3 bg-gray-900/30 border border-gray-850 rounded-xl hover:border-pink-500/10 transition-all"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5 flex-1 min-w-0">
                        <button
                          type="button"
                          id={`btn-toggle-task-${t.id}`}
                          onClick={() => toggleTask(t.id)}
                          className="text-pink-400 hover:text-pink-300 shrink-0 cursor-pointer"
                        >
                          {t.completed ? (
                            <CheckCircle2 className="h-4.5 w-4.5 fill-pink-500/10" />
                          ) : (
                            <div className="h-4.5 w-4.5 rounded border border-gray-700 hover:border-pink-500" />
                          )}
                        </button>
                        <span className={`text-xs font-sans font-medium truncate ${t.completed ? 'line-through text-gray-600' : 'text-gray-200'}`}>
                          {t.title}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {/* Sparkle Split Button! */}
                        {!t.subtasks && !t.completed && (
                          <button
                            id={`btn-split-task-${t.id}`}
                            onClick={() => handleSplitTask(t.id, t.title)}
                            disabled={splittingTaskId !== null}
                            className={`p-1 rounded bg-pink-950/40 text-pink-400 hover:text-pink-300 hover:bg-pink-900/40 border border-pink-500/20 text-[10px] flex items-center gap-1 cursor-pointer transition-all ${splittingTaskId === t.id ? 'animate-pulse' : ''}`}
                            title="Split Task with Riko AI"
                          >
                            <Sparkles className="h-3 w-3" />
                            <span>{splittingTaskId === t.id ? "Thinking..." : "Split"}</span>
                          </button>
                        )}

                        <span className={`text-[9px] uppercase font-bold px-1.5 py-0.2 rounded font-sans ${
                          t.priority === 'high' 
                            ? 'bg-red-950 text-red-400 border border-red-500/10' 
                            : t.priority === 'medium'
                              ? 'bg-yellow-950 text-yellow-400 border border-yellow-500/10'
                              : 'bg-green-950 text-green-400 border border-green-500/10'
                        }`}>
                          {t.priority}
                        </span>
                        <button
                          id={`btn-delete-task-${t.id}`}
                          onClick={() => deleteTask(t.id)}
                          className="p-1 text-gray-500 hover:text-red-400 hover:bg-red-950/15 rounded transition-colors cursor-pointer"
                          title="Delete task"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Expandable subtasks breakdown with Riko Pep-talk */}
                    {t.subtasks && t.subtasks.length > 0 && (
                      <div className="mt-2 border-t border-gray-800/40 pt-2 pl-7 space-y-2">
                        {/* Tsundere Peptalk Balloon */}
                        {t.peptalk && (
                          <div className="bg-pink-950/20 border border-pink-500/10 rounded-xl p-2.5 relative">
                            <div className="absolute top-3 -left-1.5 w-3 h-3 bg-gray-950 border-l border-b border-pink-500/10 rotate-45" />
                            <p className="text-[11px] text-pink-300 italic font-sans flex items-start gap-1.5">
                              <Brain className="h-3 w-3 shrink-0 text-pink-400 mt-0.5" />
                              <span>"{t.peptalk}"</span>
                            </p>
                          </div>
                        )}

                        {/* Subtasks checklist */}
                        <div className="space-y-1.5">
                          {t.subtasks.map((st) => (
                            <div key={st.id} className="flex items-center gap-2">
                              <button
                                type="button"
                                id={`btn-toggle-subtask-${st.id}`}
                                onClick={() => toggleSubtask(t.id, st.id)}
                                className="text-pink-400 hover:text-pink-300 cursor-pointer"
                              >
                                {st.completed ? (
                                  <CheckSquare className="h-3.5 w-3.5 fill-pink-500/10" />
                                ) : (
                                  <div className="h-3.5 w-3.5 rounded border border-gray-700 hover:border-pink-500" />
                                )}
                              </button>
                              <span className={`text-[11px] font-sans ${st.completed ? 'line-through text-gray-600' : 'text-gray-300'}`}>
                                {st.title}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ==================== POMODORO TAB ==================== */}
        {activeTab === 'pomodoro' && (
          <div className="space-y-5 flex flex-col items-center justify-center py-4 text-center">
            
            {/* Animated Tomato/Timer Circle */}
            <div className="relative flex items-center justify-center w-36 h-36 rounded-full border-4 border-dashed border-pink-500/30 animate-[spin_60s_linear_infinite]">
              <div className="absolute inset-2 bg-gradient-to-br from-pink-950/40 to-indigo-950/40 rounded-full flex flex-col items-center justify-center rotate-[initial]">
                {/* Fixed internal content */}
                <span className="text-[10px] uppercase font-bold text-pink-400 tracking-wider">
                  {timerMode === 'focus' ? "🍅 Focus" : "🌸 Break"}
                </span>
                <span className="text-3xl font-extrabold text-white font-mono tracking-tighter mt-1">
                  {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
                </span>
              </div>
            </div>

            {/* Controls panel */}
            <div className="space-y-4 w-full max-w-xs">
              <div className="flex items-center justify-center gap-4">
                <button
                  id="btn-reset-pomo"
                  onClick={() => {
                    setIsTicking(false);
                    setMinutes(timerMode === 'focus' ? 25 : 5);
                    setSeconds(0);
                  }}
                  className="p-3.5 rounded-full bg-gray-900 border border-gray-800 hover:border-pink-500/30 text-gray-400 hover:text-white cursor-pointer active:scale-95 transition-all"
                  title="Reset Timer"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
                <button
                  id="btn-toggle-pomo"
                  onClick={() => setIsTicking(!isTicking)}
                  className="p-5 rounded-full bg-gradient-to-r from-pink-600 to-indigo-600 border border-pink-500/20 text-white shadow-xl shadow-pink-950/20 cursor-pointer active:scale-95 transition-all hover:brightness-110"
                  title={isTicking ? "Pause" : "Start"}
                >
                  {isTicking ? <Pause className="h-6 w-6" /> : <Play className="h-6 w-6" />}
                </button>
                <div className="w-11" /> {/* Spacer for balance */}
              </div>

              {/* Focus Check Status */}
              <div className="text-xs text-gray-400 font-sans leading-relaxed flex items-center justify-center gap-1.5 bg-gray-900/60 p-2.5 rounded-2xl border border-gray-900">
                <AlertCircle className="h-4 w-4 text-pink-400 shrink-0" />
                <span>
                  {isTicking 
                    ? "Focus check active! Stay in this tab or Riko will scold you!" 
                    : "Timer paused. Set focus interval and let's get to work!"}
                </span>
              </div>

              {/* Ambient Soundscape Synthesizer Controls */}
              <div className="space-y-2 text-left bg-gray-900/40 p-3 rounded-2xl border border-gray-800/80">
                <div className="flex items-center gap-1.5 text-xs font-bold text-gray-300">
                  <Volume2 className="h-4 w-4 text-pink-400" />
                  <span>Riko's Ambient Sounds (Synth):</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    id="btn-sound-none"
                    onClick={() => setSoundSelection('none')}
                    className={`px-2 py-2 text-[10px] font-semibold rounded-xl border transition-all cursor-pointer ${
                      soundSelection === 'none'
                        ? 'bg-pink-600/20 text-pink-300 border-pink-500/30'
                        : 'bg-gray-900/40 text-gray-400 border-gray-800 hover:text-gray-200'
                    }`}
                  >
                    🔇 Muted
                  </button>
                  <button
                    id="btn-sound-lofi"
                    onClick={() => setSoundSelection('lofi')}
                    className={`px-2 py-2 text-[10px] font-semibold rounded-xl border transition-all cursor-pointer ${
                      soundSelection === 'lofi'
                        ? 'bg-pink-600/20 text-pink-300 border-pink-500/30'
                        : 'bg-gray-900/40 text-gray-400 border-gray-800 hover:text-gray-200'
                    }`}
                  >
                    🎵 Waifu Lofi pad
                  </button>
                  <button
                    id="btn-sound-rain"
                    onClick={() => setSoundSelection('rain')}
                    className={`px-2 py-2 text-[10px] font-semibold rounded-xl border transition-all cursor-pointer ${
                      soundSelection === 'rain'
                        ? 'bg-pink-600/20 text-pink-300 border-pink-500/30'
                        : 'bg-gray-900/40 text-gray-400 border-gray-800 hover:text-gray-200'
                    }`}
                  >
                    🌧️ Rain wash
                  </button>
                  <button
                    id="btn-sound-noise"
                    onClick={() => setSoundSelection('whitenoise')}
                    className={`px-2 py-2 text-[10px] font-semibold rounded-xl border transition-all cursor-pointer ${
                      soundSelection === 'whitenoise'
                        ? 'bg-pink-600/20 text-pink-300 border-pink-500/30'
                        : 'bg-gray-900/40 text-gray-400 border-gray-800 hover:text-gray-200'
                    }`}
                  >
                    🌬️ Deep Noise
                  </button>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* ==================== NOTES TAB ==================== */}
        {activeTab === 'notes' && (
          <div className="space-y-4">
            {selectedNote ? (
              <div className="p-3 bg-gray-900/60 rounded-xl border border-gray-800 space-y-3">
                <div className="flex items-center justify-between border-b border-gray-800 pb-2">
                  <h4 className="text-xs font-bold text-pink-300 truncate pr-4 font-sans">{selectedNote.title}</h4>
                  <button
                    id="btn-close-note"
                    onClick={() => setSelectedNote(null)}
                    className="text-[10px] text-gray-400 hover:text-white bg-gray-800 border border-gray-700 px-2 py-0.5 rounded cursor-pointer"
                  >
                    Back
                  </button>
                </div>
                <p className="text-xs text-gray-200 leading-relaxed whitespace-pre-wrap font-sans">{selectedNote.content}</p>
                <p className="text-[10px] text-gray-500 font-mono text-right pt-2 border-t border-gray-850/60">
                  Updated: {new Date(selectedNote.updatedAt).toLocaleDateString()}
                </p>
              </div>
            ) : (
              <>
                <form onSubmit={handleAddNote} className="space-y-2 bg-gray-900/40 p-3 rounded-xl border border-gray-850">
                  <input
                    type="text"
                    id="note-title-input"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="Note Title..."
                    className="w-full px-3 py-1.5 text-xs bg-gray-950/60 text-white border border-gray-850 rounded-lg focus:outline-none focus:border-pink-500/40 font-sans font-semibold"
                  />
                  <textarea
                    id="note-content-input"
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder="Write something sweet or useful for later, Senpai..."
                    rows={2}
                    className="w-full px-3 py-1.5 text-xs bg-gray-950/60 text-white border border-gray-850 rounded-lg focus:outline-none focus:border-pink-500/40 font-sans resize-none"
                  />
                  <button
                    type="submit"
                    id="btn-add-note"
                    disabled={!noteTitle.trim() || !noteContent.trim()}
                    className="w-full py-1.5 flex justify-center items-center gap-1.5 rounded-lg bg-pink-600 hover:bg-pink-500 text-xs text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Save Note</span>
                  </button>
                </form>

                <div className="grid grid-cols-1 gap-2">
                  {notes.length === 0 ? (
                    <p className="text-xs text-gray-500 text-center py-6 font-sans">No saved notes.</p>
                  ) : (
                    notes.map((n) => (
                      <div
                        key={n.id}
                        onClick={() => setSelectedNote(n)}
                        className="p-3 bg-gray-900/30 border border-gray-850 hover:border-pink-500/30 hover:bg-pink-950/5 rounded-xl flex items-center justify-between cursor-pointer transition-all"
                      >
                        <div className="min-w-0 pr-4">
                          <h4 className="text-xs font-semibold text-gray-200 truncate font-sans">{n.title}</h4>
                          <p className="text-[10px] text-gray-500 truncate font-sans mt-0.5">{n.content}</p>
                        </div>
                        <button
                          id={`btn-delete-note-${n.id}`}
                          onClick={(e) => deleteNote(n.id, e)}
                          className="p-1.5 text-gray-500 hover:text-red-400 hover:bg-red-950/10 rounded transition-colors cursor-pointer shrink-0"
                          title="Delete note"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* ==================== REMINDERS TAB ==================== */}
        {activeTab === 'reminders' && (
          <div className="space-y-4">
            <form onSubmit={handleAddReminder} className="space-y-2 bg-gray-900/40 p-3 rounded-xl border border-gray-850">
              <input
                type="text"
                id="reminder-text-input"
                value={reminderText}
                onChange={(e) => setReminderText(e.target.value)}
                placeholder="Remind me to..."
                className="w-full px-3 py-1.5 text-xs bg-gray-950/60 text-white border border-gray-850 rounded-lg focus:outline-none focus:border-pink-500/40 font-sans"
              />
              <div className="flex gap-2">
                <input
                  type="datetime-local"
                  id="reminder-time-input"
                  value={reminderDateTime}
                  onChange={(e) => setReminderDateTime(e.target.value)}
                  className="flex-1 px-3 py-1.5 text-xs bg-gray-950/60 text-gray-300 border border-gray-850 rounded-lg focus:outline-none focus:border-pink-500/40 font-mono"
                />
                <button
                  type="submit"
                  id="btn-add-reminder"
                  disabled={!reminderText.trim() || !reminderDateTime}
                  className="px-3 rounded-lg bg-pink-600 hover:bg-pink-500 border border-pink-500/20 text-white cursor-pointer disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </form>

            <div className="space-y-2">
              {reminders.length === 0 ? (
                <p className="text-xs text-gray-500 text-center py-6 font-sans">No active reminders.</p>
              ) : (
                reminders.map((r) => {
                  const overdue = !r.completed && isOverdue(r.dateTime);
                  return (
                    <div
                      key={r.id}
                      className={`p-3 rounded-xl border flex items-start gap-2.5 transition-all ${
                        r.completed 
                          ? 'bg-gray-950/40 border-gray-900 text-gray-500' 
                          : overdue
                            ? 'bg-red-950/20 border-red-900/40 text-red-200 shadow-md shadow-red-950/20 animate-pulse'
                            : 'bg-gray-900/40 border-gray-850 text-gray-200'
                      }`}
                    >
                      <button
                        type="button"
                        id={`btn-toggle-reminder-${r.id}`}
                        onClick={() => toggleReminder(r.id)}
                        className="text-pink-400 mt-0.5 hover:text-pink-300 cursor-pointer"
                      >
                        {r.completed ? (
                          <CheckCircle2 className="h-4.5 w-4.5 fill-pink-500/10" />
                        ) : (
                          <div className={`h-4.5 w-4.5 rounded border hover:border-pink-500 ${overdue ? 'border-red-500' : 'border-gray-700'}`} />
                        )}
                      </button>

                      <div className="flex-grow min-w-0">
                        <p className={`text-xs font-medium font-sans leading-relaxed ${r.completed ? 'line-through text-gray-600' : ''}`}>
                          {r.text}
                        </p>
                        <div className="flex items-center gap-1.5 mt-1">
                          <Clock className={`h-3 w-3 ${overdue ? 'text-red-400' : 'text-gray-500'}`} />
                          <span className={`text-[10px] font-mono ${overdue ? 'text-red-400 font-bold' : 'text-gray-400'}`}>
                            {new Date(r.dateTime).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                          </span>
                          {overdue && (
                            <span className="text-[9px] bg-red-950 text-red-400 border border-red-500/20 px-1 rounded uppercase font-bold font-sans tracking-wide">
                              OVERDUE
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        id={`btn-delete-reminder-${r.id}`}
                        onClick={() => deleteReminder(r.id)}
                        className="p-1 text-gray-500 hover:text-red-400 hover:bg-red-950/10 rounded transition-colors cursor-pointer shrink-0"
                        title="Delete reminder"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
