import React, { useState, useEffect, useRef, useCallback } from "react";
import { createRoot } from "react-dom/client";
import { GoogleGenAI, Type } from "@google/genai";
import {
  Plus,
  Trash2,
  CheckCircle,
  Circle,
  Sparkles,
  Loader2,
  Calendar,
  LayoutList,
  AlertCircle,
  Moon,
  Sun,
  Flag,
  Filter,
  TrendingUp,
  Clock,
  Target,
  Zap,
  Star,
  ChevronDown,
  Flame,
  Trophy,
  PartyPopper,
  Rocket,
  GripVertical,
  Edit3,
  X,
  Check,
  Bell,
  Volume2,
  VolumeX
} from "lucide-react";

// Initialize Gemini API (only if API key is available)
const apiKey = process.env.API_KEY || "";
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

// --- Types ---

type Priority = "high" | "medium" | "low";
type FilterType = "all" | "active" | "completed";

interface Task {
  id: string;
  title: string;
  completed: boolean;
  isAiGenerated?: boolean;
  subtasks?: Task[];
  parentId?: string;
  createdAt: number;
  priority: Priority;
  completedAt?: number;
}

interface Streak {
  current: number;
  best: number;
  lastCompletedDate: string;
}

const priorityConfig = {
  high: { label: "كبيره", color: "red", icon: "🔥" },
  medium: { label: "نص نص", color: "amber", icon: "⚡" },
  low: { label: "مش اوي", color: "green", icon: "🌱" },
};

// --- Confetti Component ---
const Confetti: React.FC<{ active: boolean }> = ({ active }) => {
  if (!active) return null;
  
  const particles = Array.from({ length: 50 }, (_, i) => ({
    id: i,
    x: Math.random() * 100,
    delay: Math.random() * 0.5,
    duration: 1 + Math.random() * 2,
    color: ['#3B82F6', '#8B5CF6', '#EC4899', '#10B981', '#F59E0B', '#EF4444'][Math.floor(Math.random() * 6)]
  }));

  return (
    <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
      {particles.map((p) => (
        <div
          key={p.id}
          className="absolute w-3 h-3 rounded-full animate-confetti"
          style={{
            left: `${p.x}%`,
            backgroundColor: p.color,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
          }}
        />
      ))}
    </div>
  );
};

// --- Toast Notification Component ---
const Toast: React.FC<{ message: string; type: 'success' | 'info' | 'warning'; visible: boolean; icon?: React.ReactNode }> = ({ message, type, visible, icon }) => {
  const bgColor = type === 'success' ? 'bg-green-500' : type === 'warning' ? 'bg-amber-500' : 'bg-blue-500';
  
  return (
    <div className={`fixed bottom-24 left-1/2 -translate-x-1/2 ${bgColor} text-white px-6 py-3 rounded-2xl shadow-2xl flex items-center gap-3 transition-all duration-500 z-50 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10 pointer-events-none'}`}>
      {icon}
      <span className="font-medium">{message}</span>
    </div>
  );
};

// --- Components ---

const App = () => {
  const [tasks, setTasks] = useState<Task[]>(() => {
    const saved = localStorage.getItem("arabic-tasks-app");
    return saved ? JSON.parse(saved) : [];
  });
  const [inputValue, setInputValue] = useState("");
  const [loadingAi, setLoadingAi] = useState<string | null>(null);
  const [isSuggesting, setIsSuggesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem("dark-mode");
    return saved === "true";
  });
  const [filter, setFilter] = useState<FilterType>("all");
  const [selectedPriority, setSelectedPriority] = useState<Priority>("medium");
  const [showPriorityMenu, setShowPriorityMenu] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'info' | 'warning'; visible: boolean; icon?: React.ReactNode }>({ message: '', type: 'info', visible: false });
  const [streak, setStreak] = useState<Streak>(() => {
    const saved = localStorage.getItem("task-streak");
    return saved ? JSON.parse(saved) : { current: 0, best: 0, lastCompletedDate: '' };
  });
  const [soundEnabled, setSoundEnabled] = useState(() => {
    const saved = localStorage.getItem("sound-enabled");
    return saved !== "false";
  });
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState("");
  const [showDuaaPopup, setShowDuaaPopup] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Sound effects
  const playSound = useCallback((type: 'complete' | 'add' | 'delete') => {
    if (!soundEnabled) return;
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    if (type === 'complete') {
      oscillator.frequency.setValueAtTime(523.25, audioContext.currentTime);
      oscillator.frequency.setValueAtTime(659.25, audioContext.currentTime + 0.1);
      oscillator.frequency.setValueAtTime(783.99, audioContext.currentTime + 0.2);
    } else if (type === 'add') {
      oscillator.frequency.setValueAtTime(440, audioContext.currentTime);
      oscillator.frequency.setValueAtTime(550, audioContext.currentTime + 0.1);
    } else {
      oscillator.frequency.setValueAtTime(300, audioContext.currentTime);
      oscillator.frequency.setValueAtTime(200, audioContext.currentTime + 0.1);
    }
    
    gainNode.gain.setValueAtTime(0.1, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3);
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.3);
  }, [soundEnabled]);

  // Show toast helper
  const showToast = useCallback((message: string, type: 'success' | 'info' | 'warning', icon?: React.ReactNode) => {
    setToast({ message, type, visible: true, icon });
    setTimeout(() => setToast(prev => ({ ...prev, visible: false })), 3000);
  }, []);

  // Update streak
  const updateStreak = useCallback(() => {
    const today = new Date().toDateString();
    setStreak(prev => {
      if (prev.lastCompletedDate === today) return prev;
      
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const isConsecutive = prev.lastCompletedDate === yesterday.toDateString();
      
      const newCurrent = isConsecutive ? prev.current + 1 : 1;
      const newBest = Math.max(newCurrent, prev.best);
      
      return { current: newCurrent, best: newBest, lastCompletedDate: today };
    });
  }, []);

  useEffect(() => {
    localStorage.setItem("arabic-tasks-app", JSON.stringify(tasks));
  }, [tasks]);

  useEffect(() => {
    localStorage.setItem("task-streak", JSON.stringify(streak));
  }, [streak]);

  useEffect(() => {
    localStorage.setItem("sound-enabled", String(soundEnabled));
  }, [soundEnabled]);

  // Duaa popup timer - shows every 1 minute
  useEffect(() => {
    const interval = setInterval(() => {
      setShowDuaaPopup(true);
    }, 60000); // 60 seconds = 1 minute
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    localStorage.setItem("dark-mode", String(darkMode));
    if (darkMode) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [darkMode]);

  const addTask = (title: string, parentId?: string, priority: Priority = selectedPriority) => {
    const newTask: Task = {
      id: crypto.randomUUID(),
      title,
      completed: false,
      createdAt: Date.now(),
      parentId,
      priority,
    };

    if (parentId) {
      setTasks((prev) =>
        prev.map((t) => {
          if (t.id === parentId) {
            return {
              ...t,
              subtasks: [...(t.subtasks || []), newTask],
            };
          }
          return t;
        })
      );
    } else {
      setTasks((prev) => [newTask, ...prev]);
    }
    playSound('add');
    showToast('تمت إضافة المهمة بنجاح', 'success', <Plus size={18} />);
  };

  const toggleTask = (id: string, parentId?: string) => {
    let wasCompleted = false;
    
    if (parentId) {
      setTasks((prev) =>
        prev.map((t) => {
          if (t.id === parentId && t.subtasks) {
            return {
              ...t,
              subtasks: t.subtasks.map((st) => {
                if (st.id === id) {
                  wasCompleted = !st.completed;
                  return { ...st, completed: !st.completed, completedAt: !st.completed ? Date.now() : undefined };
                }
                return st;
              }),
            };
          }
          return t;
        })
      );
    } else {
      setTasks((prev) =>
        prev.map((t) => {
          if (t.id === id) {
            wasCompleted = !t.completed;
            return { ...t, completed: !t.completed, completedAt: !t.completed ? Date.now() : undefined };
          }
          return t;
        })
      );
    }
    
    if (wasCompleted) {
      playSound('complete');
      updateStreak();
      
      // Check if all tasks are completed for confetti
      const allCompleted = tasks.filter(t => t.id !== id).every(t => t.completed) && tasks.length > 0;
      if (allCompleted || tasks.length === 1) {
        setShowConfetti(true);
        showToast('🎉 رائع! أنجزت كل مهامك!', 'success', <Trophy size={18} />);
        setTimeout(() => setShowConfetti(false), 3000);
      } else {
        showToast('أحسنت! تم إنجاز المهمة', 'success', <CheckCircle size={18} />);
      }
    }
  };

  const deleteTask = (id: string, parentId?: string) => {
    if (parentId) {
      setTasks((prev) =>
        prev.map((t) => {
          if (t.id === parentId && t.subtasks) {
            return {
              ...t,
              subtasks: t.subtasks.filter((st) => st.id !== id),
            };
          }
          return t;
        })
      );
    } else {
      setTasks((prev) => prev.filter((t) => t.id !== id));
    }
    playSound('delete');
  };

  const updateTaskTitle = (id: string, newTitle: string, parentId?: string) => {
    if (!newTitle.trim()) return;
    
    if (parentId) {
      setTasks((prev) =>
        prev.map((t) => {
          if (t.id === parentId && t.subtasks) {
            return {
              ...t,
              subtasks: t.subtasks.map((st) =>
                st.id === id ? { ...st, title: newTitle } : st
              ),
            };
          }
          return t;
        })
      );
    } else {
      setTasks((prev) =>
        prev.map((t) => (t.id === id ? { ...t, title: newTitle } : t))
      );
    }
    setEditingTaskId(null);
    setEditingValue("");
    showToast('تم تعديل المهمة', 'info', <Edit3 size={18} />);
  };

  const clearCompleted = () => {
    setTasks((prev) => prev.filter((t) => !t.completed));
    showToast('تم حذف المهام المكتملة', 'info', <Trash2 size={18} />);
  };

  const handleAiBreakdown = async (task: Task) => {
    if (loadingAi) return;
    if (!ai) {
      setError("ميزة الذكاء الاصطناعي غير متاحة حالياً");
      return;
    }
    setLoadingAi(task.id);
    setError(null);

    try {
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `قم بتقسيم المهمة التالية إلى 3-5 خطوات فرعية صغيرة وقابلة للتنفيذ باللغة العربية: "${task.title}".`,
        config: {
          systemInstruction:
            "أنت مساعد إنتاجية ذكي. هدفك هو مساعدة المستخدم على إنجاز المهام بتقسيمها. أجب فقط بمصفوفة JSON من النصوص (strings).",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
      });

      const subtaskTitles = JSON.parse(response.text || "[]");

      if (Array.isArray(subtaskTitles)) {
        setTasks((prev) =>
          prev.map((t) => {
            if (t.id === task.id) {
              const newSubtasks = subtaskTitles.map((title: string) => ({
                id: crypto.randomUUID(),
                title,
                completed: false,
                isAiGenerated: true,
                parentId: task.id,
                createdAt: Date.now(),
                priority: task.priority,
              }));
              return {
                ...t,
                subtasks: [...(t.subtasks || []), ...newSubtasks],
              };
            }
            return t;
          })
        );
      }
    } catch (err) {
      console.error(err);
      setError("حدث خطأ أثناء الاتصال بالذكاء الاصطناعي. يرجى المحاولة مرة أخرى.");
    } finally {
      setLoadingAi(null);
    }
  };

  const handleSmartAdd = async () => {
    if (!inputValue.trim()) return;
    if (!ai) {
      // If no AI, just add as regular task
      addTask(inputValue.trim());
      setInputValue("");
      return;
    }
    setIsSuggesting(true);
    setError(null);

    try {
      // If the input is complex, let AI parse it. If simple, just add it.
      // We'll trust the user used the "Sparkles" button for a reason.
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `حلل النص التالي واستخرج منه قائمة مهام منظمة باللغة العربية: "${inputValue}"`,
        config: {
          systemInstruction:
            "حول نص المستخدم إلى قائمة مهام واضحة وموجزة. إذا كان النص عبارة عن هدف كبير، قم باقتراح مهام لتحقيقه. أرجع النتيجة كمصفوفة JSON من النصوص (strings).",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
      });

      const suggestedTasks = JSON.parse(response.text || "[]");
      
      if (Array.isArray(suggestedTasks) && suggestedTasks.length > 0) {
        const newTasks = suggestedTasks.map((title: string) => ({
          id: crypto.randomUUID(),
          title,
          completed: false,
          isAiGenerated: true,
          createdAt: Date.now(),
          priority: selectedPriority,
        }));
        setTasks((prev) => [...newTasks, ...prev]);
        setInputValue("");
      } else {
        // Fallback if AI returns empty
        addTask(inputValue);
        setInputValue("");
      }
    } catch (err) {
      console.error(err);
      // Fallback to normal add on error
      addTask(inputValue);
      setInputValue("");
    } finally {
      setIsSuggesting(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (inputValue.trim()) {
        addTask(inputValue);
        setInputValue("");
      }
    }
  };

  // Stats
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.completed).length;
  const activeTasks = tasks.filter((t) => !t.completed).length;
  const progress = totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100);
  const highPriorityTasks = tasks.filter((t) => t.priority === "high" && !t.completed).length;
  
  // Filtered tasks
  const filteredTasks = tasks.filter((task) => {
    if (filter === "active") return !task.completed;
    if (filter === "completed") return task.completed;
    return true;
  });

  // Sort by priority (high first)
  const sortedTasks = [...filteredTasks].sort((a, b) => {
    const priorityOrder = { high: 0, medium: 1, low: 2 };
    return priorityOrder[a.priority] - priorityOrder[b.priority];
  });

  return (
    <div className={`min-h-screen transition-colors duration-300 ${darkMode ? "bg-slate-900 text-white" : "bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50 text-slate-800"} pb-20`}>
      {/* Confetti */}
      <Confetti active={showConfetti} />
      
      {/* Toast Notification */}
      <Toast {...toast} />

      {/* Duaa Popup */}
      {showDuaaPopup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-fadeIn">
          <div className={`${darkMode ? "bg-slate-800 border-slate-700" : "bg-white border-slate-200"} border-2 rounded-3xl p-8 mx-4 max-w-sm text-center shadow-2xl animate-scaleIn`}>
            <div className="text-5xl mb-4">🤲</div>
            <h3 className={`text-xl font-bold mb-3 ${darkMode ? "text-white" : "text-slate-800"}`}>
              فضلاً الدعاء لـ عمرو بالرحمة
            </h3>
            <p className={`text-sm mb-6 ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
              اللهم اغفر له وارحمه وعافه واعف عنه
            </p>
            <button
              onClick={() => setShowDuaaPopup(false)}
              className="px-8 py-3 bg-gradient-to-r from-blue-500 to-purple-600 text-white rounded-xl font-bold hover:opacity-90 transition-all shadow-lg"
            >
              آمين 🤍
            </button>
          </div>
        </div>
      )}
      
      {/* Header Section */}
      <header className={`${darkMode ? "bg-slate-800/90 border-slate-700" : "bg-white/80"} backdrop-blur-lg shadow-lg border-b sticky top-0 z-10`}>
        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-gradient-to-br from-blue-500 to-indigo-600 p-2.5 rounded-xl text-white shadow-lg shadow-blue-500/30 animate-pulse-slow">
              <LayoutList size={24} />
            </div>
            <div>
              <h1 className={`text-2xl font-bold bg-gradient-to-r ${darkMode ? "from-blue-400 to-purple-400" : "from-blue-600 to-purple-600"} bg-clip-text text-transparent`}>تاسكي</h1>
              <p className={`text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>لا تؤجل عمل اليوم إلى الغد... ممكن لبعد غد</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {/* Streak Badge */}
            {streak.current > 0 && (
              <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl ${darkMode ? "bg-orange-500/20 text-orange-400" : "bg-orange-100 text-orange-600"} animate-bounce-slow`}>
                <Flame size={16} className="animate-flicker" />
                <span className="text-sm font-bold">{streak.current}</span>
              </div>
            )}
            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={`p-2.5 rounded-xl transition-all duration-300 ${darkMode ? "bg-slate-700 hover:bg-slate-600" : "bg-slate-100 hover:bg-slate-200"} ${soundEnabled ? "text-blue-500" : "text-slate-400"}`}
              title={soundEnabled ? "إيقاف الصوت" : "تشغيل الصوت"}
            >
              {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
            </button>
            <button
              onClick={() => setDarkMode(!darkMode)}
              className={`p-2.5 rounded-xl transition-all duration-300 ${darkMode ? "bg-slate-700 text-yellow-400 hover:bg-slate-600" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
            >
              {darkMode ? <Sun size={20} /> : <Moon size={20} />}
            </button>
            <div className="text-left mr-2">
              <div className={`text-lg font-bold ${darkMode ? "text-blue-400" : "text-blue-600"}`}>
                {new Date().toLocaleDateString("ar-EG", { weekday: "long" })}
              </div>
              <div className={`text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                {new Date().toLocaleDateString("ar-EG", { day: "numeric", month: "long" })}
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-6">
        {/* Stats Cards */}
        <div className="grid grid-cols-4 gap-3">
          <div className={`${darkMode ? "bg-slate-800/80" : "bg-white"} rounded-2xl p-4 shadow-lg border ${darkMode ? "border-slate-700" : "border-slate-100"} hover:scale-105 transition-transform duration-300 group cursor-pointer`}>
            <div className="flex items-center gap-2 mb-2">
              <div className="p-2 rounded-lg bg-blue-100 text-blue-600 group-hover:scale-110 transition-transform">
                <Target size={18} />
              </div>
            </div>
            <div className={`text-2xl font-bold ${darkMode ? "text-white" : "text-slate-800"} tabular-nums`}>{totalTasks}</div>
            <div className={`text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>إجمالي</div>
          </div>
          <div className={`${darkMode ? "bg-slate-800/80" : "bg-white"} rounded-2xl p-4 shadow-lg border ${darkMode ? "border-slate-700" : "border-slate-100"} hover:scale-105 transition-transform duration-300 group cursor-pointer`}>
            <div className="flex items-center gap-2 mb-2">
              <div className="p-2 rounded-lg bg-green-100 text-green-600 group-hover:scale-110 transition-transform">
                <CheckCircle size={18} />
              </div>
            </div>
            <div className={`text-2xl font-bold ${darkMode ? "text-white" : "text-slate-800"} tabular-nums`}>{completedTasks}</div>
            <div className={`text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>مكتملة</div>
          </div>
          <div className={`${darkMode ? "bg-slate-800/80" : "bg-white"} rounded-2xl p-4 shadow-lg border ${darkMode ? "border-slate-700" : "border-slate-100"} hover:scale-105 transition-transform duration-300 group cursor-pointer`}>
            <div className="flex items-center gap-2 mb-2">
              <div className="p-2 rounded-lg bg-red-100 text-red-600 group-hover:scale-110 transition-transform">
                <Zap size={18} />
              </div>
            </div>
            <div className={`text-2xl font-bold ${darkMode ? "text-white" : "text-slate-800"} tabular-nums`}>{highPriorityTasks}</div>
            <div className={`text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>عاجلة</div>
          </div>
          <div className={`${darkMode ? "bg-gradient-to-br from-orange-500/20 to-red-500/20 border-orange-500/30" : "bg-gradient-to-br from-orange-50 to-red-50 border-orange-200"} rounded-2xl p-4 shadow-lg border hover:scale-105 transition-transform duration-300 group cursor-pointer`}>
            <div className="flex items-center gap-2 mb-2">
              <div className="p-2 rounded-lg bg-orange-100 text-orange-600 group-hover:scale-110 transition-transform">
                <Flame size={18} className="animate-flicker" />
              </div>
            </div>
            <div className={`text-2xl font-bold ${darkMode ? "text-orange-400" : "text-orange-600"} tabular-nums`}>{streak.current}</div>
            <div className={`text-xs ${darkMode ? "text-orange-300/70" : "text-orange-500"}`}>سلسلة 🔥</div>
          </div>
        </div>

        {/* Progress Card */}
        <div className="bg-gradient-to-l from-blue-500 via-indigo-500 to-purple-600 rounded-2xl p-6 text-white shadow-2xl shadow-blue-500/20 relative overflow-hidden group">
          <div className="absolute top-0 left-0 w-full h-full opacity-10 pointer-events-none">
             <svg width="100%" height="100%">
               <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                 <path d="M 40 0 L 0 0 0 40" fill="none" stroke="white" strokeWidth="1"/>
               </pattern>
               <rect width="100%" height="100%" fill="url(#grid)" />
             </svg>
          </div>
          <div className="absolute -top-10 -left-10 w-40 h-40 bg-white/10 rounded-full blur-3xl group-hover:scale-150 transition-transform duration-700"></div>
          <div className="absolute -bottom-10 -right-10 w-40 h-40 bg-white/10 rounded-full blur-3xl group-hover:scale-150 transition-transform duration-700"></div>
          
          <div className="relative z-10 flex justify-between items-end">
            <div>
              <h2 className="text-2xl font-bold mb-1 flex items-center gap-2">
                {progress === 100 ? (
                  <><Trophy className="animate-bounce" size={28} /> أحسنت صنعاً!</>
                ) : progress > 70 ? (
                  <><Rocket className="animate-pulse" size={28} /> شارفت على الانتهاء!</>
                ) : progress > 50 ? (
                  <><TrendingUp size={28} /> استمر!</>
                ) : progress > 0 ? (
                  <><Zap size={28} /> هيا نبدأ!</>
                ) : (
                  <><Target size={28} /> أضف مهامك</>
                )}
              </h2>
              <p className="text-blue-100 text-sm">
                {activeTasks === 0 && totalTasks > 0 ? "🎉 أنجزت كل مهامك!" : activeTasks === 0 ? "ابدأ بإضافة مهامك" : `${activeTasks === 1 ? "ليك مهمة مكملتهاش" : `ليك ${activeTasks} مهام مكملتهاش`}`}
              </p>
            </div>
            <div className="text-5xl font-black opacity-90 tabular-nums">
              {progress}%
            </div>
          </div>
          
          {/* Progress Bar */}
          <div className="mt-4 bg-black/20 rounded-full h-3 w-full overflow-hidden backdrop-blur-sm">
            <div 
              className="bg-gradient-to-r from-white to-blue-200 h-full rounded-full transition-all duration-1000 ease-out shadow-lg relative overflow-hidden"
              style={{ width: `${progress}%` }}
            >
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent animate-shimmer"></div>
            </div>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className={`flex gap-2 p-1.5 ${darkMode ? "bg-slate-800" : "bg-white"} rounded-xl shadow-lg`}>
          {[
            { key: "all", label: "الكل", count: totalTasks },
            { key: "active", label: "نشطة", count: activeTasks },
            { key: "completed", label: "مكتملة", count: completedTasks },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setFilter(tab.key as FilterType)}
              className={`flex-1 py-2.5 px-4 rounded-lg font-medium text-sm transition-all duration-300 flex items-center justify-center gap-2 ${
                filter === tab.key
                  ? "bg-gradient-to-r from-blue-500 to-indigo-500 text-white shadow-lg"
                  : darkMode ? "text-slate-400 hover:text-white hover:bg-slate-700" : "text-slate-500 hover:text-slate-800 hover:bg-slate-100"
              }`}
            >
              {tab.label}
              <span className={`text-xs px-1.5 py-0.5 rounded-full ${filter === tab.key ? "bg-white/20" : darkMode ? "bg-slate-700" : "bg-slate-200"}`}>
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Input Area */}
        <div className={`${darkMode ? "bg-slate-800" : "bg-white"} rounded-2xl shadow-xl p-4 space-y-3`}>
          <div className="relative">
            <div className={`absolute inset-y-0 right-4 flex items-center pointer-events-none ${darkMode ? "text-slate-500" : "text-slate-400"}`}>
              <Plus size={20} />
            </div>
            <input
              type="text"
              className={`w-full text-lg py-4 pr-12 pl-4 rounded-xl border-2 focus:ring-4 transition-all outline-none ${
                darkMode 
                  ? "bg-slate-700 border-slate-600 text-white placeholder:text-slate-500 focus:border-blue-500 focus:ring-blue-500/20" 
                  : "bg-slate-50 border-slate-200 focus:border-blue-500 focus:ring-blue-100 placeholder:text-slate-400"
              }`}
              placeholder="أضف مهمة جديدة..."
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
            />
          </div>
          
          <div className="flex items-center gap-2">
            {/* Priority Selector */}
            <div className="relative">
              <button
                onClick={() => setShowPriorityMenu(!showPriorityMenu)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 transition-all ${
                  darkMode 
                    ? "bg-slate-700 border-slate-600 hover:border-slate-500" 
                    : "bg-slate-50 border-slate-200 hover:border-slate-300"
                }`}
              >
                <span>{priorityConfig[selectedPriority].icon}</span>
                <span className={`text-sm font-medium ${darkMode ? "text-slate-300" : "text-slate-600"}`}>
                  {priorityConfig[selectedPriority].label}
                </span>
                <ChevronDown size={16} className={darkMode ? "text-slate-400" : "text-slate-500"} />
              </button>
              
              {showPriorityMenu && (
                <div className={`absolute top-full mt-2 right-0 ${darkMode ? "bg-slate-700" : "bg-white"} rounded-xl shadow-xl border ${darkMode ? "border-slate-600" : "border-slate-200"} py-2 z-20 min-w-[140px]`}>
                  {(["high", "medium", "low"] as Priority[]).map((p) => (
                    <button
                      key={p}
                      onClick={() => {
                        setSelectedPriority(p);
                        setShowPriorityMenu(false);
                      }}
                      className={`w-full px-4 py-2 flex items-center gap-2 text-sm transition-colors ${
                        darkMode ? "hover:bg-slate-600" : "hover:bg-slate-50"
                      } ${selectedPriority === p ? (darkMode ? "bg-slate-600" : "bg-slate-100") : ""}`}
                    >
                      <span>{priorityConfig[p].icon}</span>
                      <span className={darkMode ? "text-slate-200" : "text-slate-700"}>{priorityConfig[p].label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            
            <div className="flex-1"></div>
            
            <button
              onClick={handleSmartAdd}
              disabled={!inputValue.trim() || isSuggesting}
              className={`p-2.5 rounded-xl flex items-center gap-2 transition-all ${
                inputValue.trim() 
                  ? "bg-gradient-to-r from-purple-500 to-pink-500 text-white hover:shadow-lg hover:shadow-purple-500/30 hover:scale-105" 
                  : darkMode ? "bg-slate-700 text-slate-500 cursor-not-allowed" : "bg-slate-100 text-slate-300 cursor-not-allowed"
              }`}
              title="توليد ذكي للمهام"
            >
              {isSuggesting ? (
                <Loader2 className="animate-spin" size={20} />
              ) : (
                <Sparkles size={20} />
              )}
            </button>
            <button
              onClick={() => {
                if(inputValue.trim()) {
                  addTask(inputValue);
                  setInputValue("");
                }
              }}
              disabled={!inputValue.trim()}
              className={`px-6 py-2.5 rounded-xl font-bold transition-all ${
                inputValue.trim()
                  ? "bg-gradient-to-r from-blue-500 to-indigo-500 text-white hover:shadow-lg hover:shadow-blue-500/30 hover:scale-105"
                  : darkMode ? "bg-slate-700 text-slate-500 cursor-not-allowed" : "bg-slate-100 text-slate-400 cursor-not-allowed"
              }`}
            >
              إضافة
            </button>
          </div>
        </div>
        
        {error && (
            <div className="bg-red-50 text-red-600 p-4 rounded-xl flex items-center gap-3 text-sm animate-pulse border border-red-200">
                <AlertCircle size={20} />
                {error}
            </div>
        )}

        {/* Tasks List */}
        <div className="space-y-4">
          {/* Clear completed button */}
          {completedTasks > 0 && filter !== "active" && (
            <div className="flex justify-end">
              <button
                onClick={clearCompleted}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                  darkMode 
                    ? "text-slate-400 hover:text-red-400 hover:bg-red-500/10" 
                    : "text-slate-500 hover:text-red-500 hover:bg-red-50"
                }`}
              >
                <Trash2 size={16} />
                حذف المكتملة ({completedTasks})
              </button>
            </div>
          )}
          
          {sortedTasks.length === 0 ? (
            <div className={`text-center py-16 ${darkMode ? "text-slate-400 bg-slate-800/80 border-slate-700" : "text-slate-400 bg-white border-slate-200"} rounded-2xl border-2 border-dashed relative overflow-hidden`}>
              <div className="absolute inset-0 opacity-5">
                <div className="absolute top-10 left-10 w-20 h-20 bg-blue-500 rounded-full blur-3xl"></div>
                <div className="absolute bottom-10 right-10 w-20 h-20 bg-purple-500 rounded-full blur-3xl"></div>
              </div>
              <div className={`${darkMode ? "bg-slate-700" : "bg-gradient-to-br from-blue-50 to-indigo-50"} w-20 h-20 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg`}>
                {filter === "completed" ? (
                  <CheckCircle size={36} className="text-green-500" />
                ) : filter === "active" ? (
                  <Rocket size={36} className="text-blue-500" />
                ) : (
                  <Sparkles size={36} className="text-purple-500 animate-pulse" />
                )}
              </div>
              <p className="text-xl font-bold mb-2">
                {filter === "completed" ? "لا توجد مهام مكتملة" : filter === "active" ? "🎉 أنجزت كل مهامك!" : "ابدأ رحلة الإنتاجية"}
              </p>
              <p className="text-sm opacity-70">
                {filter === "completed" ? "أكمل بعض المهام لتظهر هنا" : filter === "active" ? "استمتع بوقتك أو أضف مهام جديدة" : "أضف مهمتك الأولى واستخدم الذكاء الاصطناعي"}
              </p>
              {filter === "all" && (
                <button 
                  onClick={() => inputRef.current?.focus()}
                  className="mt-6 px-6 py-3 bg-gradient-to-r from-blue-500 to-indigo-500 text-white rounded-xl font-bold shadow-lg hover:shadow-xl hover:scale-105 transition-all inline-flex items-center gap-2"
                >
                  <Plus size={20} />
                  أضف مهمة جديدة
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {sortedTasks.map((task, index) => (
                <div 
                  key={task.id} 
                  className="animate-slideIn"
                  style={{ animationDelay: `${index * 50}ms` }}
                >
                  <TaskItem
                    task={task}
                    onToggle={toggleTask}
                    onDelete={deleteTask}
                    onBreakdown={handleAiBreakdown}
                    onEdit={(id, title) => {
                      setEditingTaskId(id);
                      setEditingValue(title);
                    }}
                    onSaveEdit={updateTaskTitle}
                    editingTaskId={editingTaskId}
                    editingValue={editingValue}
                    setEditingValue={setEditingValue}
                    loadingAi={loadingAi}
                    darkMode={darkMode}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className={`fixed bottom-0 left-0 right-0 py-3 text-center ${darkMode ? "bg-slate-900/90 text-slate-400" : "bg-white/90 text-slate-500"} backdrop-blur-lg border-t ${darkMode ? "border-slate-800" : "border-slate-200"}`}>
        <p className="text-sm">
          جميع الحقوق محفوظة لـ <span className="font-bold bg-gradient-to-r from-blue-500 to-purple-500 bg-clip-text text-transparent">محمد طايل</span> 🔥
        </p>
        <p className="text-xs mt-1 opacity-70">better call tayal</p>
      </footer>
    </div>
  );
};

// --- Subcomponents ---

interface TaskItemProps {
  task: Task;
  onToggle: (id: string, parentId?: string) => void;
  onDelete: (id: string, parentId?: string) => void;
  onBreakdown: (task: Task) => Promise<void> | void;
  onEdit: (id: string, title: string) => void;
  onSaveEdit: (id: string, newTitle: string, parentId?: string) => void;
  editingTaskId: string | null;
  editingValue: string;
  setEditingValue: (value: string) => void;
  loadingAi: string | null;
  darkMode: boolean;
}

const TaskItem: React.FC<TaskItemProps> = ({
  task,
  onToggle,
  onDelete,
  onBreakdown,
  onEdit,
  onSaveEdit,
  editingTaskId,
  editingValue,
  setEditingValue,
  loadingAi,
  darkMode,
}) => {
  const isBreakingDown = loadingAi === task.id;
  const isEditing = editingTaskId === task.id;
  const priority = task.priority || "medium";

  const priorityColors = {
    high: "border-l-red-500",
    medium: "border-l-amber-500",
    low: "border-l-green-500",
  };

  const handleEditKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      onSaveEdit(task.id, editingValue, task.parentId);
    } else if (e.key === "Escape") {
      onEdit("", "");
    }
  };

  return (
    <div className={`group ${darkMode ? "bg-slate-800/80 border-slate-700 hover:bg-slate-800" : "bg-white border-slate-200 hover:shadow-xl"} rounded-2xl border-2 ${priorityColors[priority]} border-l-4 shadow-lg hover:scale-[1.01] transition-all duration-300 overflow-hidden ${task.completed ? "opacity-75" : ""}`}>
      <div className="p-4 flex items-start gap-3">
        {/* Checkbox with animation */}
        <button
          onClick={() => onToggle(task.id, task.parentId)}
          className={`mt-1 flex-shrink-0 transition-all duration-300 transform hover:scale-125 active:scale-95 ${
            task.completed ? "text-green-500" : darkMode ? "text-slate-500 hover:text-blue-400" : "text-slate-300 hover:text-blue-500"
          }`}
        >
          {task.completed ? (
            <CheckCircle className="w-6 h-6 animate-checkmark" />
          ) : (
            <Circle className="w-6 h-6" />
          )}
        </button>

        {/* Content */}
        <div className="flex-grow min-w-0">
          {isEditing ? (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={editingValue}
                onChange={(e) => setEditingValue(e.target.value)}
                onKeyDown={handleEditKeyDown}
                className={`flex-1 px-3 py-1 rounded-lg border-2 outline-none ${
                  darkMode 
                    ? "bg-slate-700 border-blue-500 text-white" 
                    : "bg-white border-blue-500 text-slate-800"
                }`}
                autoFocus
              />
              <button
                onClick={() => onSaveEdit(task.id, editingValue, task.parentId)}
                className="p-1.5 rounded-lg bg-green-500 text-white hover:bg-green-600 transition-colors"
              >
                <Check size={16} />
              </button>
              <button
                onClick={() => onEdit("", "")}
                className="p-1.5 rounded-lg bg-slate-500 text-white hover:bg-slate-600 transition-colors"
              >
                <X size={16} />
              </button>
            </div>
          ) : (
            <p
              onDoubleClick={() => !task.completed && onEdit(task.id, task.title)}
              className={`text-lg leading-snug break-words transition-all duration-300 cursor-pointer ${
                task.completed 
                  ? darkMode ? "text-slate-500 line-through" : "text-slate-400 line-through" 
                  : darkMode ? "text-white font-medium" : "text-slate-800 font-medium"
              }`}
              title="انقر مرتين للتعديل"
            >
              {task.title}
            </p>
          )}
          
          {/* Metadata Badges */}
          <div className="flex flex-wrap gap-2 mt-2">
            {task.isAiGenerated && (
               <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-gradient-to-r from-purple-100 to-pink-100 text-purple-600 font-medium animate-pulse-slow">
                 <Sparkles size={10} />
                 اقتراح ذكي
               </span>
            )}
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium transition-all ${
              priority === "high" ? "bg-red-100 text-red-600" :
              priority === "medium" ? "bg-amber-100 text-amber-600" :
              "bg-green-100 text-green-600"
            }`}>
              {priorityConfig[priority].icon} {priorityConfig[priority].label}
            </span>
            {task.completed && task.completedAt && (
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium ${darkMode ? "bg-slate-700 text-slate-400" : "bg-slate-100 text-slate-500"}`}>
                <CheckCircle size={10} />
                {new Date(task.completedAt).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" })}
              </span>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all duration-300">
          {!task.completed && !task.parentId && (
            <>
              <button
                onClick={() => onEdit(task.id, task.title)}
                className={`p-2 rounded-xl transition-all duration-300 ${
                  darkMode 
                    ? "text-slate-400 hover:text-blue-400 hover:bg-blue-500/20" 
                    : "text-slate-400 hover:text-blue-600 hover:bg-blue-50"
                }`}
                title="تعديل"
              >
                <Edit3 className="w-5 h-5" />
              </button>
              <button
                onClick={() => onBreakdown(task)}
                disabled={isBreakingDown}
                className={`p-2 rounded-xl transition-all duration-300 ${
                  isBreakingDown 
                    ? "bg-purple-100 text-purple-600 animate-pulse" 
                    : darkMode 
                      ? "text-slate-400 hover:text-purple-400 hover:bg-purple-500/20" 
                      : "text-slate-400 hover:text-purple-600 hover:bg-purple-50"
                }`}
                title="تقسيم المهمة بالذكاء الاصطناعي"
              >
                {isBreakingDown ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Sparkles className="w-5 h-5" />
                )}
              </button>
            </>
          )}
          <button
            onClick={() => onDelete(task.id, task.parentId)}
            className={`p-2 rounded-xl transition-all duration-300 hover:scale-110 ${darkMode ? "text-slate-400 hover:text-red-400 hover:bg-red-500/20" : "text-slate-400 hover:text-red-500 hover:bg-red-50"}`}
            title="حذف"
          >
            <Trash2 className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Subtasks Section with progress */}
      {task.subtasks && task.subtasks.length > 0 && (
        <div className={`${darkMode ? "bg-slate-900/50 border-slate-700" : "bg-slate-50/80 border-slate-100"} border-t p-4 pr-11 space-y-3`}>
            <div className="flex items-center gap-2 mb-3">
                <div className={`h-px ${darkMode ? "bg-slate-700" : "bg-slate-200"} flex-grow`}></div>
                <span className={`text-xs font-bold ${darkMode ? "text-slate-500" : "text-slate-400"} flex items-center gap-1`}>
                  <LayoutList size={12} />
                  خطوات فرعية ({task.subtasks.filter(s => s.completed).length}/{task.subtasks.length})
                </span>
                <div className={`h-px ${darkMode ? "bg-slate-700" : "bg-slate-200"} flex-grow`}></div>
            </div>
            {/* Subtask progress bar */}
            <div className={`h-1.5 rounded-full ${darkMode ? "bg-slate-700" : "bg-slate-200"} overflow-hidden mb-3`}>
              <div 
                className="h-full bg-gradient-to-r from-green-400 to-emerald-500 rounded-full transition-all duration-500"
                style={{ width: `${(task.subtasks.filter(s => s.completed).length / task.subtasks.length) * 100}%` }}
              />
            </div>
          {task.subtasks.map((subtask, idx) => (
            <div 
              key={subtask.id} 
              className={`flex items-start gap-3 group/sub p-2 rounded-lg transition-all ${darkMode ? "hover:bg-slate-800" : "hover:bg-white"}`}
              style={{ animationDelay: `${idx * 30}ms` }}
            >
              <button
                onClick={() => onToggle(subtask.id, task.id)}
                className={`mt-0.5 transition-all duration-300 transform hover:scale-125 active:scale-95 ${
                  subtask.completed ? "text-green-500" : darkMode ? "text-slate-600 hover:text-blue-400" : "text-slate-300 hover:text-blue-500"
                }`}
              >
                 {subtask.completed ? (
                    <CheckCircle className="w-4 h-4" />
                  ) : (
                    <Circle className="w-4 h-4" />
                  )}
              </button>
              <span
                className={`text-sm flex-grow transition-all duration-300 ${
                  subtask.completed 
                    ? darkMode ? "text-slate-600 line-through" : "text-slate-400 line-through" 
                    : darkMode ? "text-slate-300" : "text-slate-700"
                }`}
              >
                {subtask.title}
              </span>
              <button
                onClick={() => onDelete(subtask.id, task.id)}
                className={`opacity-0 group-hover/sub:opacity-100 p-1 rounded-lg transition-all hover:scale-110 ${darkMode ? "text-slate-500 hover:text-red-400 hover:bg-red-500/10" : "text-slate-300 hover:text-red-500 hover:bg-red-50"}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const root = createRoot(document.getElementById("root")!);
root.render(<App />);