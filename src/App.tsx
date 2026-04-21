import * as React from 'react';
import { useState, useEffect, useMemo, useRef, Component, ErrorInfo, ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { formatDistanceToNow, differenceInSeconds, format } from 'date-fns';
import { 
  Timer, 
  Calendar, 
  BarChart3, 
  Settings, 
  HelpCircle, 
  Bell, 
  User,
  CheckCircle,
  Plus,
  Target,
  Moon,
  Users,
  Waves,
  ArrowRight,
  X,
  ChevronRight,
  TrendingUp,
  Clock,
  Hourglass,
  LogOut,
  LogIn,
  AlertTriangle,
  Coffee,
  Activity as ActivityIcon,
  FileText
} from 'lucide-react';
import { playBeep } from './lib/audio';
import { useTimeTracker } from './hooks/useTimeTracker';
import { Activity, ActivityType, TimeEntry, PlannedTask, RepeatType, Note, AppSettings, TrackingWindow } from './types';
import { cn } from './lib/utils';
import { 
  auth, 
  db, 
  doc, 
  setDoc, 
  onSnapshot, 
  updateDoc, 
  signInWithPopup, 
  GoogleAuthProvider, 
  signOut,
  handleFirestoreError,
  OperationType
} from './firebase';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';

// --- Error Boundary ---
interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends React.Component<any, any> {
  public state: ErrorBoundaryState = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      let errorMessage = "Something went wrong.";
      try {
        const parsed = JSON.parse(this.state.error?.message || "");
        if (parsed.error && parsed.operationType) {
          errorMessage = `Database Error: ${parsed.error} during ${parsed.operationType} on ${parsed.path || 'unknown path'}`;
        }
      } catch (e) {
        errorMessage = this.state.error?.message || errorMessage;
      }

      return (
        <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#141414] border border-red-900/30 rounded-2xl p-8 text-center">
            <AlertTriangle className="w-12 h-12 text-red-500 mx-auto mb-4" />
            <h2 className="text-xl font-medium text-white mb-2">Application Error</h2>
            <p className="text-white/60 text-sm mb-6">{errorMessage}</p>
            <button 
              onClick={() => window.location.reload()}
              className="px-6 py-2 bg-white text-black rounded-full text-sm font-medium hover:bg-white/90 transition-colors"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return (this as any).props.children;
  }
}

// --- Auth Component ---
const Auth = ({ user }: { user: FirebaseUser | null }) => {
  const handleLogin = async () => {
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error("Login failed:", error);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  if (user) {
    return (
      <button 
        onClick={handleLogout}
        className="flex items-center gap-2 px-3 py-1.5 rounded-full hover:bg-white/5 transition-colors text-white/60 hover:text-white"
      >
        <LogOut className="w-4 h-4" />
        <span className="text-xs font-medium">Sign Out</span>
      </button>
    );
  }

  return (
    <button 
      onClick={handleLogin}
      className="flex items-center gap-2 px-4 py-2 bg-white text-black rounded-full hover:bg-white/90 transition-colors text-sm font-medium"
    >
      <LogIn className="w-4 h-4" />
      <span>Sign in with Google</span>
    </button>
  );
};

// --- Icons Mapping ---
const iconMap: Record<string, any> = {
  Target, Moon, Users, Waves, Timer, Calendar, BarChart3, Settings, Coffee, Activity: ActivityIcon
};

// --- Components ---

const Sidebar = ({ activeTab, setActiveTab, currentActivity, user }: { activeTab: string, setActiveTab: (t: string) => void, currentActivity: Activity, user: FirebaseUser | null }) => {
  const navItems = [
    { id: 'active', label: 'Active Task', icon: Timer },
    { id: 'calendar', label: 'Flow/Calendar', icon: Calendar },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  ];

  return (
    <aside className="fixed bottom-0 left-0 right-0 h-16 md:h-screen md:w-64 md:top-0 z-40 bg-surface flex flex-row md:flex-col py-0 md:py-8 px-2 md:px-6 font-headline antialiased tracking-tight border-t md:border-t-0 md:border-r border-outline-variant/10">
      <div className="hidden md:block mb-12">
        <h1 className={cn("text-2xl font-bold tracking-tighter", currentActivity.color.replace('bg-', 'text-'))}>Chroma Flow</h1>
        <p className="text-[10px] uppercase tracking-[0.2em] text-on-surface-variant mt-1 opacity-60">Stay in the flow</p>
      </div>
      <nav className="flex-1 flex flex-row md:flex-col justify-around md:justify-start items-center md:items-stretch space-y-0 md:space-y-6 w-full">
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            className={cn(
              "flex flex-col md:flex-row items-center justify-center md:justify-start space-y-1 md:space-y-0 md:space-x-4 w-full text-center md:text-left transition-all group py-2 md:pl-4",
              activeTab === item.id 
                ? cn("font-bold md:border-l-4 border-t-2 md:border-t-0", currentActivity.color.replace('bg-', 'text-'), currentActivity.color.replace('bg-', 'border-')) 
                : "text-on-surface-variant hover:text-primary md:pl-5 md:border-l-4 border-t-2 md:border-t-0 border-transparent"
            )}
          >
            <item.icon size={20} className="md:w-5 md:h-5 w-5 h-5" />
            <span className="text-[10px] md:text-sm tracking-wide">{item.label}</span>
          </button>
        ))}
      </nav>
      <div className="hidden md:block mt-auto pt-8 space-y-6">
        <button 
          onClick={() => setActiveTab('settings')}
          className="flex items-center space-x-4 text-on-surface-variant hover:text-primary pl-5 transition-colors w-full text-left"
        >
          <Settings size={20} />
          <span className="text-sm tracking-wide">Settings</span>
        </button>
        <button className="flex items-center space-x-4 text-on-surface-variant hover:text-primary pl-5 transition-colors w-full text-left">
          <HelpCircle size={20} />
          <span className="text-sm tracking-wide">Support</span>
        </button>
        <button 
          onClick={async () => {
            if (!user) {
              const provider = new GoogleAuthProvider();
              try {
                await signInWithPopup(auth, provider);
              } catch (error) {
                console.error("Login failed:", error);
              }
            } else {
              setActiveTab('settings');
            }
          }}
          className="pt-6 mt-6 border-t border-outline-variant/10 flex items-center space-x-3 w-full text-left hover:bg-white/5 transition-colors p-2 rounded-lg"
        >
          <div className="w-8 h-8 rounded-full bg-surface-container-highest overflow-hidden flex items-center justify-center border border-white/10">
            {user?.photoURL ? (
              <img 
                src={user.photoURL} 
                alt="Profile" 
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-white/5">
                <User size={16} className="text-white/40" />
              </div>
            )}
          </div>
          <div className="flex flex-col">
            <span className="text-xs font-bold text-on-surface">
              {user?.displayName || 'Incognito'}
            </span>
            <span className="text-[10px] text-on-surface-variant">
              {user ? `${currentActivity.name} Mode` : 'Click to Sign In'}
            </span>
          </div>
        </button>
      </div>
    </aside>
  );
};

const Header = ({ currentActivity, user }: { currentActivity: Activity, user: FirebaseUser | null }) => (
  <header className={cn("fixed top-0 right-0 w-full md:w-[calc(100%-16rem)] z-30 flex justify-end items-center h-16 px-6 md:px-12 bg-transparent font-headline text-sm tracking-widest uppercase transition-colors duration-1000", currentActivity.color.replace('bg-', 'text-'))}>
    <div className="flex items-center space-x-8">
      <button className="hover:opacity-70 transition-opacity"><Bell size={20} /></button>
      <button className="hover:opacity-70 transition-opacity">
        {user?.photoURL ? (
          <img src={user.photoURL} alt="Profile" className="w-5 h-5 rounded-full object-cover" referrerPolicy="no-referrer" />
        ) : (
          <User size={20} />
        )}
      </button>
    </div>
  </header>
);

const ActiveTaskView = ({ 
  currentActivity, 
  currentEntry, 
  history,
  activities,
  plannedTasks,
  onStripClick,
  onSwitchClick,
  activeTab,
  setActiveTab,
  settings,
  user,
  addNote,
  extendSession,
  extensionUntil,
  isIndefinite,
  switchActivity
}: { 
  currentActivity: Activity, 
  currentEntry: any,
  history: any[],
  activities: Activity[],
  plannedTasks: any[],
  onStripClick: () => void,
  onSwitchClick: () => void,
  activeTab: string,
  setActiveTab: (t: string) => void,
  settings: AppSettings,
  user: FirebaseUser | null,
  addNote: (note: Omit<Note, 'id' | 'timestamp'>) => void,
  extendSession: (minutes: number | 'indefinite') => void,
  extensionUntil: number | null,
  isIndefinite: boolean,
  switchActivity: (activityId: string, minDuration?: number) => void,
  key?: string
}) => {
  const [elapsed, setElapsed] = useState(() => 
    currentEntry ? Math.max(0, differenceInSeconds(Date.now(), currentEntry.startTime)) : 0
  );
  const [currentTime, setCurrentTime] = useState(new Date());
  const [noteText, setNoteText] = useState('');
  const [lastBeepMins, setLastBeepMins] = useState<number | null>(null);

  useEffect(() => {
    if (!settings.trackingWindowEnabled || !settings.trackingWindows.length || isIndefinite || currentActivity.id === 'idle') return;

    const interval = setInterval(() => {
      const now = Date.now();
      
      if (extensionUntil) {
        if (now >= extensionUntil) {
          switchActivity('idle', settings.minActivityDuration);
        }
        return;
      }

      const windowEnd = getNextWindowEnd(new Date(now), settings.trackingWindows);
      if (!windowEnd) {
        switchActivity('idle', settings.minActivityDuration);
        return;
      }

      const remainingMs = windowEnd - now;
      const remainingMins = Math.ceil(remainingMs / (1000 * 60));

      if (remainingMins === 10 && lastBeepMins !== 10) {
        playBeep(1);
        setLastBeepMins(10);
      } else if (remainingMins === 5 && lastBeepMins !== 5) {
        playBeep(3);
        setLastBeepMins(5);
      } else if (remainingMs <= 0) {
        switchActivity('idle', settings.minActivityDuration);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [settings.trackingWindowEnabled, settings.trackingWindows, extensionUntil, isIndefinite, lastBeepMins, switchActivity, currentActivity.id, settings.minActivityDuration]);

  useEffect(() => {
    if (!currentEntry) {
      const interval = setInterval(() => setCurrentTime(new Date()), 1000);
      return () => clearInterval(interval);
    }
    
    const updateElapsed = () => {
      setElapsed(Math.max(0, differenceInSeconds(Date.now(), currentEntry.startTime)));
      setCurrentTime(new Date());
    };

    updateElapsed();
    const interval = setInterval(updateElapsed, 1000);
    return () => clearInterval(interval);
  }, [currentEntry]);

  const formatTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  };

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);

  const todayHistory = history.filter(entry => {
    return entry.startTime >= todayStart.getTime() && entry.startTime <= todayEnd.getTime();
  });

  const getStripStyle = (startTime: number, endTime: number) => {
    const startOfDay = todayStart.getTime();
    const totalMs = 24 * 60 * 60 * 1000;
    const top = ((startTime - startOfDay) / totalMs) * 100;
    const height = ((endTime - startTime) / totalMs) * 100;
    return { top: `${Math.max(0, top)}%`, height: `${Math.min(100 - top, height)}%` };
  };

  // Find next planned task
  const now = new Date();
  const nextTask = getTasksForDate(plannedTasks, now)
    .map(t => ({ ...t, taskTime: new Date(t.startTime) }))
    .filter(t => t.taskTime > now)
    .sort((a, b) => a.taskTime.getTime() - b.taskTime.getTime())[0];

  const activeWindow = settings.trackingWindowEnabled ? getActiveWindow(currentTime, settings.trackingWindows) : null;
  const windowEnd = activeWindow ? getNextWindowEnd(currentTime, settings.trackingWindows) : null;
  const effectiveEnd = extensionUntil || windowEnd;
  const remainingMinsUI = effectiveEnd ? Math.ceil((effectiveEnd - currentTime.getTime()) / (1000 * 60)) : null;

  const showExtensionUI = settings.trackingWindowEnabled && 
    !isIndefinite && 
    currentActivity.id !== 'idle' &&
    remainingMinsUI !== null && 
    remainingMinsUI <= 15;

  return (
    <motion.main 
      key={currentActivity.id}
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className={cn("w-full min-h-screen relative flex items-center justify-center overflow-hidden transition-colors duration-1000 pb-16 md:pb-0", currentActivity.color)}
    >
      <div className="absolute inset-0 pointer-events-none opacity-40 bg-gradient-to-tr from-black/20 via-transparent to-white/10" />
      
      <div className="absolute top-0 left-0 right-0 z-[60] p-4 md:p-8">
        <TopNav activeTab={activeTab} setActiveTab={setActiveTab} currentActivity={currentActivity} currentTime={currentTime} settings={settings} user={user} />
      </div>

      {/* Left Timeline Strip */}
      <div 
        className="absolute left-0 top-0 bottom-16 md:bottom-0 w-4 hover:w-6 transition-all z-50 bg-black/10 cursor-pointer border-r border-white/5"
        onClick={onStripClick}
      >
        {todayHistory.map((entry, idx) => {
          const activity = activities.find(a => a.id === entry.activityId);
          if (!activity) return null;
          return (
            <div 
              key={idx}
              className={cn("absolute left-0 right-0 opacity-80", activity.color)}
              style={getStripStyle(entry.startTime, entry.endTime)}
            />
          );
        })}
        {currentEntry && (
          <div 
            className={cn("absolute left-0 right-0 opacity-100 animate-pulse", currentActivity.color)}
            style={getStripStyle(currentEntry.startTime, Date.now())}
          />
        )}
      </div>

      <div className="relative z-10 flex flex-col items-center text-center px-6 max-w-full">
        <button 
          onClick={onSwitchClick}
          className="group relative"
        >
          <h2 className="font-headline font-extrabold text-6xl sm:text-8xl md:text-[10rem] lg:text-[12rem] tracking-tighter text-white mb-6 drop-shadow-2xl uppercase leading-[0.85] break-words w-full transition-transform group-hover:scale-[1.02] active:scale-95">
            {currentActivity.name}
          </h2>
          <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity">
            <span className="text-[10px] font-bold tracking-[0.3em] uppercase text-white/60">Click to Switch</span>
          </div>
        </button>

        <div className="flex flex-col items-center">
          <span className="font-headline font-light text-4xl sm:text-5xl md:text-6xl leading-none text-white/80 tracking-tight mb-6">
            {formatTime(elapsed)}
          </span>
          <div className="w-32 md:w-48 h-[2px] bg-white/20 relative overflow-hidden rounded-full mb-8">
            <motion.div 
              initial={{ width: 0 }}
              animate={{ width: '66%' }}
              className="absolute top-0 left-0 h-full bg-white shadow-[0_0_20px_rgba(255,255,255,0.8)]" 
            />
          </div>

          {settings.trackingWindowEnabled && activeWindow && currentActivity.id !== 'idle' && (
            <div className="flex items-center gap-2 mb-8 opacity-60 hover:opacity-100 transition-opacity">
              <Hourglass size={12} className="text-white" />
              <span className="text-[10px] font-bold tracking-widest uppercase text-white">
                Ends at {activeWindow.endTime}
              </span>
            </div>
          )}
          
          <button 
            onClick={onSwitchClick}
            className="px-6 py-2 rounded-full border border-white/20 text-[10px] font-bold tracking-widest uppercase text-white/60 hover:bg-white/10 hover:text-white transition-all active:scale-95 mb-8"
          >
            Switch Activity
          </button>

          <form 
            onSubmit={(e) => {
              e.preventDefault();
              if (noteText.trim() && currentEntry) {
                addNote({ text: noteText.trim(), linkedId: currentEntry.id });
                setNoteText('');
              }
            }}
            className="relative w-full max-w-sm"
          >
            <input
              type="text"
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Jot down a note..."
              className="w-full bg-white/5 border border-white/10 rounded-full pl-6 pr-12 py-3 text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-1 focus:ring-white/30 transition-all"
            />
            <button 
              type="submit"
              disabled={!noteText.trim()}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-white/40 hover:text-white disabled:opacity-50 transition-colors"
            >
              <Plus size={16} />
            </button>
          </form>
        </div>
      </div>

      {nextTask && (
        <button 
          onClick={() => onSwitchClick()}
          className="absolute bottom-24 md:bottom-8 right-6 md:right-12 text-right group"
        >
          <span className="text-[9px] md:text-[10px] font-label font-bold tracking-[0.2em] text-white/40 uppercase block transition-colors group-hover:text-white/80">
            Next: {nextTask.name || activities.find(a => a.id === nextTask.activityId)?.name} {formatTimeDisplay(nextTask.startTime, nextTask.timezone)}
          </span>
        </button>
      )}

      <AnimatePresence>
        {showExtensionUI && (
          <motion.div
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            className="absolute bottom-20 md:bottom-12 left-1/2 -translate-x-1/2 z-[70] bg-black/40 backdrop-blur-xl border border-white/10 rounded-2xl p-6 flex flex-col items-center gap-4 shadow-2xl min-w-[300px]"
          >
            <div className="flex items-center gap-3">
              <Hourglass size={16} className="text-white/60 animate-pulse" />
              <div className="text-center">
                <p className="text-[10px] font-bold uppercase tracking-widest text-white/40 mb-1">Window Ending Soon</p>
                <p className="text-sm font-bold text-white">Remaining: {remainingMinsUI} min</p>
              </div>
            </div>
            
            <div className="flex gap-2 w-full">
              <button 
                onClick={() => extendSession(15)}
                className="flex-1 px-4 py-2 bg-white/10 hover:bg-white/20 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all"
              >
                +15m
              </button>
              <button 
                onClick={() => extendSession(60)}
                className="flex-1 px-4 py-2 bg-white/10 hover:bg-white/20 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all"
              >
                +1h
              </button>
              <button 
                onClick={() => extendSession('indefinite')}
                className="flex-1 px-4 py-2 bg-white/10 hover:bg-white/20 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all"
              >
                Indefinite
              </button>
            </div>
            
            <button 
              onClick={() => switchActivity('idle', settings.minActivityDuration)}
              className="w-full py-2 border border-white/5 hover:bg-red-500/10 hover:border-red-500/20 text-white/40 hover:text-red-400 rounded-lg text-[9px] font-bold uppercase tracking-[0.2em] transition-all"
            >
              Stop Now
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.main>
  );
};

const ActivitySwitcher = ({ 
  activities, 
  onSelect, 
  onClose,
  onAdd,
  currentActivity
}: { 
  activities: Activity[], 
  onSelect: (id: string) => void,
  onClose: () => void,
  onAdd: () => void,
  currentActivity: Activity
}) => {
  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[70] bg-background/80 backdrop-blur-3xl flex items-center justify-center p-6 md:p-12"
    >
      <button onClick={onClose} className="absolute top-8 right-8 text-on-surface-variant hover:text-primary transition-colors">
        <X size={32} />
      </button>

      <div className="max-w-4xl w-full flex flex-col items-center gap-16">
        <header className="text-center">
          <h2 className="font-headline font-bold text-4xl md:text-5xl text-on-surface mb-4 tracking-tight">Select Activity</h2>
          <p className="font-body text-on-surface-variant tracking-wide">Change your current state of mind.</p>
        </header>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 w-full">
          {activities.map((activity) => {
            const Icon = iconMap[activity.icon] || Target;
            return (
              <button 
                key={activity.id}
                onClick={() => onSelect(activity.id)}
                className={cn(
                  "group relative overflow-hidden h-32 md:h-48 rounded-xl flex items-end p-6 transition-all duration-300 hover:scale-[1.02] active:scale-95",
                  activity.color
                )}
              >
                <div className="absolute top-6 right-6 opacity-20 group-hover:opacity-100 transition-opacity">
                  <Icon size={32} />
                </div>
                <div className="z-10 text-left">
                  <span className="block font-label text-[10px] uppercase tracking-[0.2em] text-white/60 mb-1">
                    {activity.type}
                  </span>
                  <h3 className="font-headline font-extrabold text-2xl text-white">{activity.name}</h3>
                </div>
                <div className="absolute inset-0 bg-white/5 opacity-0 group-hover:opacity-100 transition-opacity" />
              </button>
            );
          })}
        </div>

        <button 
          onClick={onAdd}
          className="flex items-center gap-3 px-8 py-4 bg-surface-container-highest/40 hover:bg-surface-container-highest/60 backdrop-blur-lg rounded-full border border-white/10 transition-all active:scale-95 group"
        >
          <Plus size={20} className={cn("transition-transform group-hover:rotate-90", currentActivity.color.replace('bg-', 'text-'))} />
          <span className={cn("font-label text-sm uppercase tracking-widest font-bold", currentActivity.color.replace('bg-', 'text-'))}>Add Custom Activity</span>
        </button>
      </div>
    </motion.div>
  );
};

const AddActivityView = ({ 
  onAdd, 
  onClose,
  currentActivity
}: { 
  onAdd: (a: Omit<Activity, 'id'>) => void, 
  onClose: () => void,
  currentActivity: Activity
}) => {
  const [name, setName] = useState('');
  const [type, setType] = useState<ActivityType>('productivity');
  const [color, setColor] = useState('bg-[#3F51B5]');

  const colors = [
    { name: 'Indigo', value: 'bg-[#3F51B5]' },
    { name: 'Coral', value: 'bg-[#d73357]' },
    { name: 'Lime', value: 'bg-[#c1fd7c]' },
    { name: 'Lavender', value: 'bg-[#cbd0ef]' },
    { name: 'Rose', value: 'bg-[#ff6e84]' },
    { name: 'Slate', value: 'bg-[#767575]' },
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name) return;
    onAdd({
      name,
      type,
      color,
      icon: 'Target',
    });
    onClose();
  };

  return (
    <motion.div 
      initial={{ x: '100%' }}
      animate={{ x: 0 }}
      exit={{ x: '100%' }}
      className="fixed inset-0 z-[80] bg-background flex"
    >
      <div className="w-full max-w-4xl mx-auto flex flex-col px-6 md:px-12 py-12 md:py-24 relative">
        <button onClick={onClose} className="absolute top-6 md:top-12 right-6 md:right-12 p-3 rounded-full bg-surface-container-high/40 backdrop-blur-xl hover:bg-white/10 transition-all">
          <X size={24} />
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 md:gap-16 items-start">
          <div className="lg:col-span-7 space-y-8 md:space-y-12">
            <header className="space-y-4">
              <h2 className="text-4xl md:text-5xl font-headline font-extrabold tracking-tighter text-on-surface">Define your focus.</h2>
              <p className="text-on-surface-variant text-lg font-body max-w-md">Create a new container for your deep work sessions.</p>
            </header>

            <form onSubmit={handleSubmit} className="space-y-10">
              <div className="group">
                <label className="block text-[0.6875rem] font-label tracking-[0.05em] uppercase text-on-surface-variant mb-4">Task Name</label>
                <input 
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={cn(
                    "w-full bg-transparent border-0 border-b border-outline-variant/30 text-3xl font-headline font-bold py-4 focus:ring-0 transition-all placeholder:text-surface-container-highest",
                    currentActivity.color.replace('bg-', 'focus:border-')
                  )}
                  placeholder="E.g., Brand Strategy Session" 
                  type="text"
                />
              </div>

              <div className="space-y-6">
                <label className="block text-[0.6875rem] font-label tracking-[0.05em] uppercase text-on-surface-variant">Visual Anchor</label>
                <div className="flex flex-wrap gap-4">
                  {colors.map((c) => (
                    <button 
                      key={c.value}
                      type="button"
                      onClick={() => setColor(c.value)}
                      className={cn(
                        "w-12 h-12 rounded-full transition-all hover:scale-110 active:scale-95",
                        c.value,
                        color === c.value ? cn("ring-2 ring-offset-4 ring-offset-background", c.value.replace('bg-', 'ring-')) : "opacity-60"
                      )}
                    />
                  ))}
                </div>
              </div>

              <div className="pt-8 flex items-center gap-6">
                <button 
                  type="submit"
                  className={cn(
                    "group flex items-center gap-4 text-white px-10 py-5 rounded-xl font-headline font-bold text-lg transition-all transform active:scale-95 shadow-xl",
                    currentActivity.color,
                    "hover:brightness-110"
                  )}
                >
                  Create
                  <ArrowRight size={20} className="transition-transform group-hover:translate-x-1" />
                </button>
                <button type="button" onClick={onClose} className="text-on-surface-variant font-label text-sm hover:text-on-surface transition-colors">Cancel</button>
              </div>
            </form>
          </div>

          <div className="lg:col-span-5 hidden lg:block sticky top-32">
            <div className="space-y-6">
              <label className="block text-[0.6875rem] font-label tracking-[0.05em] uppercase text-on-surface-variant">Preview</label>
              <div className="relative group">
                <div className={cn("absolute -inset-4 opacity-20 blur-3xl rounded-full transition-opacity", color)} />
                <div className="relative bg-surface-container-low rounded-xl overflow-hidden aspect-[4/5] flex flex-col p-8 border border-white/5">
                  <div className="mt-auto space-y-8">
                    <div className={cn("w-12 h-1 border-t-2", color.replace('bg-', 'border-'))} />
                    <div className="space-y-2">
                      <h3 className="text-4xl font-headline font-extrabold tracking-tighter text-on-surface leading-tight">
                        {name || 'Your Task Here'}
                      </h3>
                      <div className="flex items-center gap-3">
                        <span className={cn("text-[10px] font-bold px-2 py-1 rounded uppercase tracking-widest", color, "bg-opacity-20")}>
                          {type}
                        </span>
                        <span className="text-on-surface-variant text-xs font-label">60 Minutes</span>
                      </div>
                    </div>
                    <div className="flex items-end justify-between">
                      <div className="space-y-1">
                        <p className="text-[0.6rem] font-label uppercase text-on-surface-variant tracking-widest">Next Available</p>
                        <p className="text-sm font-body font-medium text-on-surface">Today, 2:30 PM</p>
                      </div>
                      <div className="w-10 h-10 rounded-full bg-surface-container-highest flex items-center justify-center text-on-surface-variant">
                        <ArrowRight size={16} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

const getLocalDateString = (date: Date) => {
  const year = date.getFullYear();
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const day = date.getDate().toString().padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getActiveWindow = (now: Date, windows: TrackingWindow[]) => {
  const day = now.getDay();
  const h = now.getHours();
  const m = now.getMinutes();
  const currentMinutes = h * 60 + m;

  return (windows || []).find(w => {
    if (!w.days.includes(day)) return false;
    
    const [startH, startM] = w.startTime.split(':').map(Number);
    const [endH, endM] = w.endTime.split(':').map(Number);
    const startMinutes = startH * 60 + startM;
    let endMinutes = endH * 60 + endM;

    // Handle midnight as 24:00
    if (endMinutes === 0 && startMinutes > 0) endMinutes = 24 * 60;

    if (endMinutes <= startMinutes) {
      // Overnight window (e.g., 22:00 to 02:00)
      return currentMinutes >= startMinutes || currentMinutes < endMinutes;
    }

    return currentMinutes >= startMinutes && currentMinutes < endMinutes;
  });
};

const getNextWindowEnd = (now: Date, windows: TrackingWindow[]) => {
  const active = getActiveWindow(now, windows);
  if (!active) return null;
  const [h, m] = active.endTime.split(':').map(Number);
  const end = new Date(now);
  end.setHours(h, m, 0, 0);
  
  if (end <= now) {
    // If it's midnight tomorrow or similar
    end.setDate(end.getDate() + 1);
  }
  
  return end.getTime();
};

const getTasksForDate = (plannedTasks: PlannedTask[], targetDate: Date) => {
  const targetDateStr = getLocalDateString(targetDate);
  
  return plannedTasks.filter(task => {
    if (task.date === targetDateStr) return true;
    if (!task.repeat || task.repeat === 'never') return false;
    
    const startDate = new Date(task.date);
    startDate.setHours(0, 0, 0, 0);
    
    const target = new Date(targetDate);
    target.setHours(0, 0, 0, 0);
    
    if (target < startDate) return false;
    if (task.repeatEndDate && target.getTime() > task.repeatEndDate) return false;
    
    if (task.repeat === 'daily') return true;
    if (task.repeat === 'weekdays') {
      const day = target.getDay();
      return day >= 1 && day <= 5;
    }
    if (task.repeat === 'weekly') {
      return target.getDay() === startDate.getDay();
    }
    if (task.repeat === 'monthly') {
      return target.getDate() === startDate.getDate();
    }
    if (task.repeat === 'yearly') {
      return target.getDate() === startDate.getDate() && target.getMonth() === startDate.getMonth();
    }
    
    return false;
  }).map(task => {
    if (task.date === targetDateStr) return task;
    
    const originalStart = new Date(task.startTime);
    const originalEnd = new Date(task.endTime);
    
    const newStart = new Date(targetDate);
    newStart.setHours(originalStart.getHours(), originalStart.getMinutes(), originalStart.getSeconds(), originalStart.getMilliseconds());
    
    const newEnd = new Date(newStart.getTime() + (task.endTime - task.startTime));
    
    return {
      ...task,
      startTime: newStart.getTime(),
      endTime: newEnd.getTime(),
      date: targetDateStr,
      originalId: task.id,
      id: `${task.id}-${targetDateStr}`
    };
  });
};

const formatTimeDisplay = (time: string | number, timezone?: string) => {
  if (typeof time === 'number') {
    const date = new Date(time);
    if (timezone) {
      try {
        const formatter = new Intl.DateTimeFormat('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
          timeZone: timezone
        });
        return formatter.format(date);
      } catch (e) {
        console.error('Invalid timezone:', timezone);
      }
    }
    return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
  }
  return time;
};

const TaskModal = ({ 
  isOpen, 
  onClose, 
  onSave, 
  onDelete,
  initialData, 
  activities,
  currentActivity,
  settings,
  type = 'planned',
  notes = [],
  onDeleteNote
}: { 
  isOpen: boolean, 
  onClose: () => void, 
  onSave: (data: any) => void,
  onDelete?: () => void,
  initialData?: any,
  activities: Activity[],
  currentActivity: Activity,
  settings: AppSettings,
  type?: 'planned' | 'actual',
  notes?: Note[],
  onDeleteNote?: (id: string) => void
}) => {
  const formatTimeForInput = (val: any) => {
    if (!val) return '';
    const timezone = settings.timeDisplayMode === 'original' ? initialData?.timezone : undefined;
    return formatTimeDisplay(val, timezone);
  };

  const [name, setName] = useState(initialData?.name || '');
  const [activityId, setActivityId] = useState(initialData?.activityId || currentActivity.id);
  const [startDate, setStartDate] = useState(initialData?.date || getLocalDateString(new Date()));
  const [startTime, setStartTime] = useState(formatTimeForInput(initialData?.startTime) || '09:00');
  
  const initialEndDate = initialData?.endTime ? getLocalDateString(new Date(initialData.endTime)) : (initialData?.date || getLocalDateString(new Date()));
  const [endDate, setEndDate] = useState(initialEndDate);
  const [endTime, setEndTime] = useState(formatTimeForInput(initialData?.endTime) || '10:00');
  
  const [repeat, setRepeat] = useState<RepeatType>(initialData?.repeat || 'never');
  const [repeatEndDate, setRepeatEndDate] = useState(initialData?.repeatEndDate ? getLocalDateString(new Date(initialData.repeatEndDate)) : '');
  
  const [note, setNote] = useState(initialData?.note || '');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialData) {
      setName(initialData.name || '');
      setActivityId(initialData.activityId || currentActivity.id);
      setStartDate(initialData.date || getLocalDateString(new Date()));
      setStartTime(formatTimeForInput(initialData.startTime) || '09:00');
      
      const endD = initialData.endTime ? getLocalDateString(new Date(initialData.endTime)) : (initialData.date || getLocalDateString(new Date()));
      setEndDate(endD);
      setEndTime(formatTimeForInput(initialData.endTime) || '10:00');
      
      setRepeat(initialData.repeat || 'never');
      setRepeatEndDate(initialData.repeatEndDate ? getLocalDateString(new Date(initialData.repeatEndDate)) : '');
      
      setNote(initialData.note || '');
    }
  }, [initialData, activities, currentActivity]);

  const handleSave = () => {
    const start = new Date(`${startDate}T${startTime}`).getTime();
    const end = new Date(`${endDate}T${endTime}`).getTime();
    
    if (start >= end) {
      setError('Start time must be before end time');
      return;
    }

    if (repeat !== 'never' && repeatEndDate) {
      const repeatEndTimestamp = new Date(`${repeatEndDate}T23:59:59`).getTime();
      if (repeatEndTimestamp < start) {
        setError('Repeat end date must be after start date');
        return;
      }
    }
    
    setError(null);
    onSave({ 
      name, 
      activityId, 
      startTime: start, 
      endTime: end, 
      note, 
      date: startDate,
      repeat,
      repeatEndDate: repeatEndDate ? new Date(`${repeatEndDate}T23:59:59`).getTime() : null
    });
  };

  if (!isOpen) return null;

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-md flex items-center justify-center p-6"
    >
      <motion.div 
        initial={{ scale: 0.9, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        className="bg-[#141414] border border-white/10 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl"
      >
        <div className="p-8 space-y-8">
          <header className="flex justify-between items-center">
            <h3 className="text-2xl font-headline font-bold">
              {initialData?.id ? `Edit ${type === 'planned' ? 'Planned Task' : 'Flow Entry'}` : `Add ${type === 'planned' ? 'Planned Task' : 'Flow Entry'}`}
            </h3>
            <button onClick={onClose} className="text-white/40 hover:text-white transition-colors">
              <X size={24} />
            </button>
          </header>

          <div className="space-y-6">
            <div className="space-y-2">
              <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">Task Name</label>
              <input 
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                className="w-full bg-white/5 border border-white/10 rounded-lg px-4 py-3 focus:ring-1 focus:ring-white/20 outline-none transition-all"
                placeholder="E.g., Design System Review"
              />
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">Activity Type</label>
              <div className="grid grid-cols-2 gap-2">
                {activities.map((a) => (
                  <button
                    key={a.id}
                    onClick={() => setActivityId(a.id)}
                    className={cn(
                      "px-4 py-3 rounded-lg text-[10px] font-bold tracking-widest uppercase transition-all border",
                      activityId === a.id 
                        ? cn(a.color, "text-white border-transparent shadow-lg scale-[1.02]") 
                        : "bg-white/5 text-white/60 border-white/5 hover:border-white/20"
                    )}
                  >
                    {a.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4">
              <div className="space-y-2">
                <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">Starts</label>
                <div className="flex gap-2">
                  <input 
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      if (error) setError(null);
                    }}
                    className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-3 focus:ring-1 focus:ring-white/20 outline-none transition-all text-sm"
                  />
                  <input 
                    type="time"
                    value={startTime}
                    onChange={(e) => {
                      setStartTime(e.target.value);
                      if (error) setError(null);
                    }}
                    className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-3 focus:ring-1 focus:ring-white/20 outline-none transition-all text-sm"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">Ends</label>
                <div className="flex gap-2">
                  <input 
                    type="date"
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      if (error) setError(null);
                    }}
                    className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-3 focus:ring-1 focus:ring-white/20 outline-none transition-all text-sm"
                  />
                  <input 
                    type="time"
                    value={endTime}
                    onChange={(e) => {
                      setEndTime(e.target.value);
                      if (error) setError(null);
                    }}
                    className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-3 focus:ring-1 focus:ring-white/20 outline-none transition-all text-sm"
                  />
                </div>
              </div>
            </div>

            {type === 'planned' && (
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">Repeat</label>
                  <select
                    value={repeat}
                    onChange={(e) => setRepeat(e.target.value as RepeatType)}
                    className="w-full bg-white/5 border border-white/10 rounded-lg px-4 py-3 focus:ring-1 focus:ring-white/20 outline-none transition-all text-sm appearance-none"
                  >
                    <option value="never">Never</option>
                    <option value="daily">Every Day</option>
                    <option value="weekdays">Every Weekday (Mon-Fri)</option>
                    <option value="weekly">Every Week</option>
                    <option value="monthly">Every Month</option>
                    <option value="yearly">Every Year</option>
                  </select>
                </div>
                {repeat !== 'never' && (
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">End Repeat</label>
                    <input 
                      type="date"
                      value={repeatEndDate}
                      onChange={(e) => setRepeatEndDate(e.target.value)}
                      className="w-full bg-white/5 border border-white/10 rounded-lg px-4 py-3 focus:ring-1 focus:ring-white/20 outline-none transition-all text-sm"
                    />
                  </div>
                )}
              </div>
            )}

            {(initialData?.id || initialData?.originalId) && notes.filter(n => n.linkedId === (initialData.originalId || initialData.id)).length > 0 && (
              <div className="space-y-2">
                <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">Session Notes</label>
                <div className="space-y-2">
                  {notes.filter(n => n.linkedId === (initialData.originalId || initialData.id)).map(n => (
                    <div key={n.id} className="bg-white/5 border border-white/10 rounded-lg p-3 flex justify-between items-start group">
                      <div>
                        <p className="text-sm text-white/90">{n.text}</p>
                        <span className="text-[10px] text-white/40 mt-1 block">
                          {new Date(n.timestamp).toLocaleString()}
                        </span>
                      </div>
                      {onDeleteNote && (
                        <button
                          onClick={() => onDeleteNote(n.id)}
                          className="opacity-0 group-hover:opacity-100 p-1.5 hover:bg-white/10 rounded-md transition-all text-white/40 hover:text-red-400 shrink-0"
                          title="Delete note"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">Notes</label>
              <textarea 
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  if (error) setError(null);
                }}
                rows={3}
                className="w-full bg-white/5 border border-white/10 rounded-lg px-4 py-3 focus:ring-1 focus:ring-white/20 outline-none transition-all resize-none"
                placeholder="How did it go? Any thoughts?"
              />
            </div>

            {error && (
              <motion.div 
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center gap-2"
              >
                <AlertTriangle size={14} className="text-red-500" />
                <span className="text-[10px] font-bold text-red-500 uppercase tracking-wider">{error}</span>
              </motion.div>
            )}
          </div>

          <div className="flex gap-4 pt-4">
            {initialData?.id && onDelete && (
              <button 
                onClick={onDelete}
                className="flex-1 bg-red-500/10 text-red-500 py-4 rounded-xl font-bold text-xs tracking-widest uppercase hover:bg-red-500/20 transition-all"
              >
                Delete
              </button>
            )}
            <button 
              onClick={handleSave}
              className={cn(
                "flex-[2] py-4 rounded-xl font-bold text-xs tracking-widest uppercase transition-all",
                activities.find(a => a.id === activityId)?.color || "bg-white",
                "text-white hover:brightness-110 shadow-lg"
              )}
            >
              Save Changes
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};

const HOUR_HEIGHT = 128; // h-32 is 128px

const timeToMinutes = (timeStr: string) => {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
};

const minutesToTime = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
};

const timestampToMinutes = (timestamp: number, timezone?: string) => {
  if (timezone) {
    try {
      const formatter = new Intl.DateTimeFormat('en-US', {
        hour: 'numeric',
        minute: 'numeric',
        hour12: false,
        timeZone: timezone
      });
      const parts = formatter.formatToParts(new Date(timestamp));
      const hour = parseInt(parts.find(p => p.type === 'hour')?.value || '0');
      const minute = parseInt(parts.find(p => p.type === 'minute')?.value || '0');
      return hour * 60 + minute;
    } catch (e) {
      console.error('Invalid timezone:', timezone);
    }
  }
  const date = new Date(timestamp);
  return date.getHours() * 60 + date.getMinutes();
};

const TopNav = ({ 
  activeTab, 
  setActiveTab, 
  currentActivity, 
  currentTime,
  settings,
  user
}: { 
  activeTab: string, 
  setActiveTab: (t: string) => void, 
  currentActivity: Activity, 
  currentTime?: Date,
  settings: AppSettings,
  user: FirebaseUser | null
}) => {
  const navItems = [
    { id: 'active', label: 'Active Task', icon: Timer },
    { id: 'calendar', label: 'Flow/Calendar', icon: Calendar },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const isMinimal = activeTab === 'active' && !settings.showTabsInActive;
  const showProfile = activeTab !== 'active' || settings.showProfileInActive || !user;
  const showBell = activeTab !== 'active' || settings.showBellInActive;

  const handleAuthAction = async () => {
    if (!user) {
      const provider = new GoogleAuthProvider();
      try {
        await signInWithPopup(auth, provider);
      } catch (error) {
        console.error("Login failed:", error);
      }
    } else {
      setActiveTab('settings');
    }
  };

  if (isMinimal && !showProfile && !showBell) return null;

  return (
    <nav className="flex items-center justify-between mb-8 border-b border-white/5 pb-4 px-4">
      <div className="flex items-center space-x-2 md:space-x-8">
        {!isMinimal && navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            className={cn(
              "flex items-center space-x-2 transition-all group py-2 px-3 md:px-4 rounded-lg",
              activeTab === item.id 
                ? cn("font-bold bg-white/5", activeTab === 'active' ? "text-white" : currentActivity.color.replace('bg-', 'text-')) 
                : "text-white/40 hover:text-white hover:bg-white/5"
            )}
          >
            <item.icon size={16} />
            <span className="text-[10px] md:text-xs uppercase tracking-widest font-bold">{item.label}</span>
          </button>
        ))}
      </div>
      <div className="flex items-center space-x-6">
        {showBell && (
          <button className="text-white/40 hover:text-white transition-colors"><Bell size={18} /></button>
        )}
        {showProfile && (
          <div className="flex items-center">
            {currentTime && (
              <div className="mr-6 pr-6 border-r border-white/10">
                <span className="block font-headline font-bold text-lg text-white/40 tracking-widest">
                  {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            )}
            <button 
              onClick={handleAuthAction}
              className="flex items-center space-x-3 group transition-all"
            >
              <div className="w-8 h-8 rounded-full bg-white/5 overflow-hidden border border-white/10 flex items-center justify-center group-hover:border-white/30 transition-colors">
                {user?.photoURL ? (
                  <img src={user.photoURL} alt="Profile" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-white/5">
                    <User size={16} className="text-white/40 group-hover:text-white transition-colors" />
                  </div>
                )}
              </div>
              <div className="hidden md:flex flex-col text-left">
                <span className="text-[10px] font-bold text-white group-hover:text-white/80 transition-colors">
                  {user?.displayName || 'Incognito'}
                </span>
                <span className="text-[8px] text-white/40 uppercase tracking-wider">
                  {user ? currentActivity.name : 'Sign In'}
                </span>
              </div>
            </button>
          </div>
        )}
      </div>
    </nav>
  );
};

const CalendarView = ({ 
  history, 
  activities, 
  plannedTasks,
  selectedDate,
  onDateChange,
  onUpdatePlanned,
  onDeletePlanned,
  onAddPlanned,
  onUpdateHistory,
  onDeleteHistory,
  onAddHistory,
  updateCurrentEntry,
  resetCurrentEntry,
  currentEntry,
  currentActivity,
  activeTab,
  setActiveTab,
  settings,
  user,
  notes,
  onDeleteNote
}: { 
  history: any[], 
  activities: Activity[], 
  plannedTasks: any[],
  selectedDate: Date,
  onDateChange: (date: Date) => void,
  onUpdatePlanned: (id: string, updates: any) => void,
  onDeletePlanned: (id: string) => void,
  onAddPlanned: (task: any) => void,
  onUpdateHistory: (id: string, updates: any) => void,
  onDeleteHistory: (id: string) => void,
  onAddHistory: (entry: any) => void,
  updateCurrentEntry: (updates: any) => void,
  resetCurrentEntry: () => void,
  currentEntry: any | null,
  currentActivity: Activity,
  activeTab: string,
  setActiveTab: (t: string) => void,
  settings: AppSettings,
  user: FirebaseUser | null,
  notes: Note[],
  onDeleteNote: (id: string) => void,
  key?: string 
}) => {
  const scrollContainerRef = React.useRef<HTMLDivElement>(null);
  const [viewMode, setViewMode] = useState<'daily' | 'week'>('daily');
  const [editingTask, setEditingTask] = useState<{ type: 'planned' | 'actual', data: any } | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentTimeMins, setCurrentTimeMins] = useState(timestampToMinutes(Date.now()));
  const wasInteracting = React.useRef(false);
  const [interaction, setInteraction] = useState<{
    type: 'drag' | 'resize';
    itemId: string;
    itemType: 'planned' | 'actual';
    startY: number;
    initialStartMins: number;
    initialEndMins: number;
    hasMoved: boolean;
  } | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTimeMins(timestampToMinutes(Date.now()));
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  // Scroll to current time on mount
  useEffect(() => {
    if (scrollContainerRef.current) {
      const currentPos = getPosition(minutesToTime(currentTimeMins));
      // Scroll to current time, centered in the view
      scrollContainerRef.current.scrollTop = currentPos - 200;
    }
  }, []);

  const getWeekDays = (date: Date) => {
    const start = new Date(date);
    start.setDate(date.getDate() - date.getDay() + (date.getDay() === 0 ? -6 : 1)); // Start of week (Monday)
    
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return {
        name: d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase(),
        date: d.getDate().toString(),
        fullDate: d,
        active: d.toDateString() === date.toDateString()
      };
    });
  };

  const days = getWeekDays(selectedDate);

  const filteredHistory = history.filter(entry => {
    const entryStart = entry.startTime;
    const entryEnd = entry.endTime || Date.now();
    
    if (viewMode === 'daily') {
      const dayStart = new Date(selectedDate);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(selectedDate);
      dayEnd.setHours(23, 59, 59, 999);
      return entryStart <= dayEnd.getTime() && entryEnd >= dayStart.getTime();
    }
    
    // Week view: check if entry overlaps with the current week
    const weekStart = new Date(days[0].fullDate);
    weekStart.setHours(0, 0, 0, 0);
    const weekEnd = new Date(days[6].fullDate);
    weekEnd.setHours(23, 59, 59, 999);
    return entryStart <= weekEnd.getTime() && entryEnd >= weekStart.getTime();
  });

  const filteredPlanned = viewMode === 'daily' 
    ? getTasksForDate(plannedTasks, selectedDate)
    : days.flatMap(d => getTasksForDate(plannedTasks, d.fullDate));

  const hours = Array.from({ length: 25 }, (_, i) => `${i.toString().padStart(2, '0')}:00`);

  const getPosition = (startTime: string | number, timezone?: string) => {
    const tz = settings.timeDisplayMode === 'original' ? timezone : undefined;
    const mins = typeof startTime === 'string' ? timeToMinutes(startTime) : timestampToMinutes(startTime, tz);
    const startOfDayMins = 0; // Timeline starts at 00:00
    return (mins / 60) * HOUR_HEIGHT;
  };

  const getHeight = (startTime: string | number, endTime: string | number, timezone?: string) => {
    const tz = settings.timeDisplayMode === 'original' ? timezone : undefined;
    const startMins = typeof startTime === 'string' ? timeToMinutes(startTime) : timestampToMinutes(startTime, tz);
    const endMins = typeof endTime === 'string' ? timeToMinutes(endTime) : timestampToMinutes(endTime, tz);
    return Math.max(32, ((endMins - startMins) / 60) * HOUR_HEIGHT);
  };

  const handleTimelineClick = (time: string, column: 'planned' | 'actual') => {
    const today = getLocalDateString(selectedDate);
    const start = new Date(`${today}T${time}`).getTime();
    const endHour = parseInt(time.split(':')[0]) + 1;
    const endTimeStr = `${endHour.toString().padStart(2, '0')}:00`;
    const end = new Date(`${today}T${endTimeStr}`).getTime();

    setEditingTask({
      type: column,
      data: { 
        startTime: start, 
        endTime: end, 
        date: today 
      }
    });
    setIsModalOpen(true);
  };

  const handleTaskClick = (e: React.MouseEvent, task: any, type: 'planned' | 'actual') => {
    e.stopPropagation();
    if (interaction || wasInteracting.current) return; // Don't open modal if we were dragging or just finished
    
    let data = { ...task };
    if (type === 'planned' && task.originalId) {
      const originalTask = plannedTasks.find(t => t.id === task.originalId);
      if (originalTask) {
        data = { ...originalTask };
      }
    }
    
    // For display in modal, we pass the data as is, and TaskModal handles conversion
    setEditingTask({ type, data });
    setIsModalOpen(true);
  };

  const handleInteractionStart = (e: React.MouseEvent, item: any, itemType: 'planned' | 'actual', type: 'drag' | 'resize') => {
    e.stopPropagation();
    const startMins = timestampToMinutes(item.startTime);
    const endMins = item.endTime ? timestampToMinutes(item.endTime) : timestampToMinutes(Date.now());
    
    setInteraction({
      type,
      itemId: item.originalId || item.id,
      itemType,
      startY: e.clientY,
      initialStartMins: startMins,
      initialEndMins: endMins,
      hasMoved: false,
      originalTask: item
    });
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!interaction) return;

      const deltaY = e.clientY - interaction.startY;
      if (!interaction.hasMoved && Math.abs(deltaY) > 3) {
        setInteraction(prev => prev ? { ...prev, hasMoved: true } : null);
      }

      const deltaMins = Math.round((deltaY / HOUR_HEIGHT) * 60 / 5) * 5; // Snap to 5 mins

      if (interaction.type === 'drag') {
        const newStart = interaction.initialStartMins + deltaMins;
        const duration = interaction.initialEndMins - interaction.initialStartMins;
        const newEnd = newStart + duration;

        if (interaction.itemType === 'planned') {
          const originalTask = plannedTasks.find(t => t.id === interaction.itemId);
          if (originalTask) {
            const originalStartMins = timestampToMinutes(originalTask.startTime);
            const originalEndMins = timestampToMinutes(originalTask.endTime);
            
            const newOriginalStart = new Date(originalTask.startTime);
            newOriginalStart.setHours(Math.floor((originalStartMins + deltaMins) / 60), (originalStartMins + deltaMins) % 60, 0, 0);
            
            const newOriginalEnd = new Date(originalTask.endTime);
            newOriginalEnd.setHours(Math.floor((originalEndMins + deltaMins) / 60), (originalEndMins + deltaMins) % 60, 0, 0);

            onUpdatePlanned(interaction.itemId, { 
              startTime: newOriginalStart.getTime(), 
              endTime: newOriginalEnd.getTime() 
            });
          }
        } else {
          const today = getLocalDateString(selectedDate);
          const startTime = new Date(`${today}T${minutesToTime(newStart)}`).getTime();
          const endTime = new Date(`${today}T${minutesToTime(newEnd)}`).getTime();
          onUpdateHistory(interaction.itemId, { startTime, endTime });
        }
      } else if (interaction.type === 'resize') {
        const newEnd = interaction.initialEndMins + deltaMins;
        if (newEnd <= interaction.initialStartMins + 5) return;

        if (interaction.itemType === 'planned') {
          const originalTask = plannedTasks.find(t => t.id === interaction.itemId);
          if (originalTask) {
            const originalEndMins = timestampToMinutes(originalTask.endTime);
            const newOriginalEnd = new Date(originalTask.endTime);
            newOriginalEnd.setHours(Math.floor((originalEndMins + deltaMins) / 60), (originalEndMins + deltaMins) % 60, 0, 0);

            onUpdatePlanned(interaction.itemId, { endTime: newOriginalEnd.getTime() });
          }
        } else {
          const today = getLocalDateString(selectedDate);
          const endTime = new Date(`${today}T${minutesToTime(newEnd)}`).getTime();
          onUpdateHistory(interaction.itemId, { endTime });
        }
      }
    };

    const handleMouseUp = () => {
      if (interaction?.hasMoved) {
        wasInteracting.current = true;
        setTimeout(() => { wasInteracting.current = false; }, 100);
      }
      setInteraction(null);
    };

    if (interaction) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [interaction, onUpdatePlanned, onUpdateHistory]);

  const handleSave = (formData: any) => {
    const currentTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

    if (editingTask?.type === 'planned') {
      const plannedData = {
        ...formData,
        timezone: editingTask.data.timezone || currentTimezone
      };

      const taskId = editingTask.data.originalId || editingTask.data.id;
      if (taskId) {
        onUpdatePlanned(taskId, plannedData);
      } else {
        onAddPlanned(plannedData);
      }
    } else if (editingTask?.type === 'actual') {
      const historyData = {
        activityId: formData.activityId,
        name: formData.name,
        startTime: formData.startTime,
        endTime: formData.endTime,
        note: formData.note,
        timezone: editingTask.data.timezone || currentTimezone
      };

      if (editingTask.data.id === currentEntry?.id) {
        updateCurrentEntry(historyData);
      } else if (editingTask.data.id) {
        onUpdateHistory(editingTask.data.id, historyData);
      } else {
        onAddHistory(historyData);
      }
    }
    setIsModalOpen(false);
    setEditingTask(null);
  };

  const handleDelete = () => {
    if (editingTask?.data.id) {
      if (editingTask.type === 'planned') {
        const taskId = editingTask.data.originalId || editingTask.data.id;
        onDeletePlanned(taskId);
      } else {
        if (editingTask.data.id === currentEntry?.id) {
          resetCurrentEntry();
        } else {
          onDeleteHistory(editingTask.data.id);
        }
      }
    }
    setIsModalOpen(false);
    setEditingTask(null);
  };

  return (
    <motion.main 
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      className="w-full pt-12 px-4 md:px-12 h-screen flex flex-col bg-[#0A0A0A] text-white overflow-hidden pb-16 md:pb-0"
    >
      <div className="max-w-[1400px] w-full mx-auto h-full overflow-y-auto md:overflow-hidden">
        <TopNav activeTab={activeTab} setActiveTab={setActiveTab} currentActivity={currentActivity} settings={settings} user={user} />
        {/* Left Content (Calendar) */}
        <div className="flex flex-col h-auto md:h-full overflow-visible md:overflow-hidden">
          {/* Header Section (Fixed) */}
          <div className="shrink-0">
          <header className="flex flex-col md:flex-row justify-between items-start md:items-end mb-6 md:mb-12 gap-4 md:gap-0">
            <div>
              <h2 className="font-headline text-3xl md:text-4xl font-extrabold tracking-tight mb-2">Continuous Flow</h2>
              <div className="flex items-center gap-4">
                <p className="text-white/40 font-medium">{selectedDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
                <button 
                  onClick={() => onDateChange(new Date())}
                  className={cn(
                    "px-3 py-1 rounded-md border text-[10px] font-bold uppercase tracking-widest transition-all",
                    "bg-white/5 border-white/10 text-white/60 hover:text-white",
                    currentActivity.color.replace('bg-', 'hover:border-')
                  )}
                >
                  Today
                </button>
              </div>
            </div>
            <div className="flex bg-white/5 p-1 rounded-lg border border-white/10">
              <button 
                onClick={() => setViewMode('daily')}
                className={cn(
                  "px-6 py-2 rounded-md text-[10px] font-bold tracking-widest uppercase transition-all",
                  viewMode === 'daily' ? cn("text-white", currentActivity.color) : "text-white/40 hover:text-white"
                )}
              >
                Daily View
              </button>
              <button 
                onClick={() => setViewMode('week')}
                className={cn(
                  "px-6 py-2 rounded-md text-[10px] font-bold tracking-widest uppercase transition-all",
                  viewMode === 'week' ? cn("text-white", currentActivity.color) : "text-white/40 hover:text-white"
                )}
              >
                Week Overview
              </button>
            </div>
          </header>

          {/* Date Picker (Fixed) */}
          <div className="flex justify-between items-center mb-12 px-4">
            {days.map((day) => (
              <div 
                key={day.name} 
                onClick={() => onDateChange(day.fullDate)}
                className="flex flex-col items-center group cursor-pointer"
              >
                <span className="text-[10px] font-bold text-white/30 mb-3 group-hover:text-white/60 transition-colors">{day.name}</span>
                <div className={cn(
                  "w-10 h-10 flex items-center justify-center rounded-full text-sm font-bold transition-all relative",
                  day.active ? "text-white" : "text-white/40 group-hover:text-white/80"
                )}>
                  {day.date}
                  {day.active && <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-1 h-1 bg-white rounded-full" />}
                </div>
              </div>
            ))}
            <button 
              onClick={() => {
                const next = new Date(selectedDate);
                next.setDate(selectedDate.getDate() + 7);
                onDateChange(next);
              }}
              className="text-white/40 hover:text-white transition-colors ml-4"
            >
              <ChevronRight size={20} />
            </button>
          </div>
        </div>

        {/* Scrollable Grid Area */}
        <div 
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto scrollbar-hide relative pb-20"
        >
          {/* Flow Grid */}
          <div className={cn(
            "relative grid border-t border-white/5",
            viewMode === 'daily' ? "grid-cols-[60px_1fr_1fr]" : "grid-cols-[60px_repeat(7,1fr)]"
          )}>
            {/* Timeline Column */}
            <div className="flex flex-col pt-16">
              {hours.map(hour => (
                <div key={hour} className="h-32 text-[10px] font-bold text-white/20 flex flex-col justify-start">
                  {hour}
                </div>
              ))}
            </div>

            {viewMode === 'daily' ? (
              <>
                {/* Planned Flow Column */}
                <div className="border-l border-white/5 pt-4 px-4 relative">
                  <span className="text-[9px] font-bold tracking-[0.2em] text-white/30 uppercase mb-6 block ml-4">Planned Flow</span>
              <div className="relative min-h-[3200px]">
                {/* Clickable background slots */}
                <div className="absolute inset-0 z-0 pt-12">
                  {hours.map(h => (
                    <div 
                      key={h} 
                      onClick={() => handleTimelineClick(h, 'planned')}
                      className="h-32 border-b border-white/5 hover:bg-white/[0.02] transition-colors cursor-crosshair" 
                    />
                  ))}
                </div>
                
                <div className="relative z-10">
                  {filteredPlanned.map((task) => {
                    const activity = activities.find(a => a.id === task.activityId);
                    const top = getPosition(task.startTime, task.timezone) + 48; // Offset for header
                    const height = getHeight(task.startTime, task.endTime, task.timezone);
                    
                    return (
                      <div 
                        key={task.id} 
                        onClick={(e) => handleTaskClick(e, task, 'planned')}
                        onMouseDown={(e) => handleInteractionStart(e, task, 'planned', 'drag')}
                        style={{ 
                          top, 
                          height,
                          backgroundColor: activity ? `color-mix(in srgb, ${activity.color.replace('bg-[', '').replace(']', '')} 20%, transparent)` : undefined,
                          borderColor: activity ? activity.color.replace('bg-[', '').replace(']', '') : undefined
                        }}
                        className={cn(
                          "absolute left-0 right-0 p-4 rounded-lg border-l-4 flex flex-col justify-between cursor-pointer hover:brightness-110 transition-all group",
                          !activity && "bg-white/5 border-white/10",
                          interaction?.itemId === task.id && "z-50 ring-2 ring-white/20"
                        )}
                      >
                        <div className="overflow-hidden">
                          <div className="flex justify-between items-start">
                            <h4 className="font-headline font-bold text-xs text-white/90 truncate">
                              {task.name ? `${activity?.name}: ${task.name}` : activity?.name}
                            </h4>
                            <div className="flex items-center gap-1">
                              {notes.some(n => n.linkedId === ((task as any).originalId || task.id)) && <FileText size={10} className="text-white/40 shrink-0" title="Has session notes" />}
                              {task.note && <div className="w-1.5 h-1.5 rounded-full bg-white/40 shrink-0" title="Has inline note" />}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeletePlanned(task.id);
                                }}
                                className="opacity-0 group-hover:opacity-100 p-1 hover:bg-white/20 rounded-md transition-all"
                              >
                                <X size={10} className="text-white/60" />
                              </button>
                            </div>
                          </div>
                          {height > 60 && task.note && (
                            <p className="text-[9px] text-white/40 mt-1 line-clamp-2 italic">"{task.note}"</p>
                          )}
                        </div>
                        <span className="text-[8px] font-bold text-white/20 uppercase tracking-wider">
                          {formatTimeDisplay(task.startTime, task.timezone)} - {formatTimeDisplay(task.endTime, task.timezone)}
                        </span>
                        
                        {/* Resize handle */}
                        <div 
                          onMouseDown={(e) => handleInteractionStart(e, task, 'planned', 'resize')}
                          onClick={(e) => e.stopPropagation()}
                          className="absolute bottom-0 left-0 right-0 h-2 cursor-ns-resize group-hover:bg-white/5 transition-colors"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Actual Flow Column */}
            <div className="border-l border-white/5 pt-4 px-4 relative">
              <span className="text-[9px] font-bold tracking-[0.2em] text-white/30 uppercase mb-6 block ml-4">Actual Flow</span>
              
              <div className="relative min-h-[3200px]">
                {/* Clickable background slots */}
                <div className="absolute inset-0 z-0 pt-12">
                  {hours.map(h => (
                    <div 
                      key={h} 
                      onClick={() => handleTimelineClick(h, 'actual')}
                      className="h-32 border-b border-white/5 hover:bg-white/[0.02] transition-colors cursor-crosshair" 
                    />
                  ))}
                </div>

                <div className="relative z-10">
                  {/* Session Notes Timeline Markers */}
                  {notes.filter(n => {
                    const dayStart = new Date(selectedDate);
                    dayStart.setHours(0, 0, 0, 0);
                    const dayEnd = new Date(selectedDate);
                    dayEnd.setHours(23, 59, 59, 999);
                    return n.timestamp >= dayStart.getTime() && n.timestamp <= dayEnd.getTime();
                  }).map(note => {
                    const top = getPosition(note.timestamp) + 48;
                    return (
                      <div
                        key={`note-marker-${note.id}`}
                        className="absolute left-0 right-0 border-t-2 border-white/20 border-dashed z-20 group pointer-events-none"
                        style={{ top }}
                      >
                        <div className="absolute left-2 -top-3 bg-surface-container-high p-1 rounded-full text-white/60 group-hover:text-white transition-colors cursor-help shadow-md pointer-events-auto">
                          <FileText size={14} />
                        </div>
                        <div className="absolute left-8 -top-2 bg-surface-container-highest text-on-surface text-xs p-2 rounded shadow-xl opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity whitespace-nowrap z-30 max-w-[200px] truncate border border-white/10">
                          {note.text}
                        </div>
                      </div>
                    );
                  })}

                  {/* Past History */}
                  {filteredHistory.map((entry) => {
                    const activity = activities.find(a => a.id === entry.activityId);
                    
                    const dayStart = new Date(selectedDate);
                    dayStart.setHours(0, 0, 0, 0);
                    const dayEnd = new Date(selectedDate);
                    dayEnd.setHours(23, 59, 59, 999);
                    
                    const clampedStart = Math.max(entry.startTime, dayStart.getTime());
                    const clampedEnd = Math.min(entry.endTime || Date.now(), dayEnd.getTime());
                    
                    const top = getPosition(clampedStart, entry.timezone) + 48;
                    const height = getHeight(clampedStart, clampedEnd, entry.timezone);
                    
                    const onTrack = filteredPlanned.some(task => {
                      return entry.startTime < task.endTime && (entry.endTime || Date.now()) > task.startTime && task.activityId === entry.activityId;
                    });
                    
                    return (
                      <div 
                        key={entry.id} 
                        onClick={(e) => handleTaskClick(e, entry, 'actual')}
                        onMouseDown={(e) => handleInteractionStart(e, entry, 'actual', 'drag')}
                        style={{ 
                          top, 
                          height,
                          backgroundColor: activity ? `color-mix(in srgb, ${activity.color.replace('bg-[', '').replace(']', '')} 40%, transparent)` : undefined,
                          borderColor: activity ? activity.color.replace('bg-[', '').replace(']', '') : undefined
                        }}
                        className={cn(
                          "absolute left-0 right-0 p-4 rounded-lg border-l-4 flex flex-col justify-between cursor-pointer hover:brightness-110 transition-all group",
                          !activity && "bg-white/5 border-white/10",
                          interaction?.itemId === entry.id && "z-50 ring-2 ring-white/20"
                        )}
                      >
                        <div className="overflow-hidden">
                          <div className="flex justify-between items-start">
                            <div className="flex items-center gap-2">
                              <h4 className="font-headline font-bold text-xs text-white/90 truncate">{activity?.name}</h4>
                              {onTrack && <div className="w-1 h-1 rounded-full bg-green-500" title="On Track" />}
                            </div>
                            <div className="flex items-center gap-1">
                              {notes.some(n => n.linkedId === entry.id) && <FileText size={10} className="text-white/40 shrink-0" title="Has session notes" />}
                              {entry.note && <div className="w-1.5 h-1.5 rounded-full bg-white/40 shrink-0" title="Has inline note" />}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteHistory(entry.id);
                                }}
                                className="opacity-0 group-hover:opacity-100 p-1 hover:bg-white/20 rounded-md transition-all"
                              >
                                <X size={10} className="text-white/60" />
                              </button>
                            </div>
                          </div>
                          {height > 60 && entry.note && (
                            <p className="text-[9px] text-white/40 mt-1 line-clamp-2 italic">"{entry.note}"</p>
                          )}
                        </div>
                        <span className="text-[8px] font-bold text-white/20 uppercase tracking-wider">
                          {new Date(entry.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })} - 
                          {entry.endTime ? new Date(entry.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }) : 'Now'}
                        </span>

                        {/* Resize handle */}
                        <div 
                          onMouseDown={(e) => handleInteractionStart(e, entry, 'actual', 'resize')}
                          onClick={(e) => e.stopPropagation()}
                          className="absolute bottom-0 left-0 right-0 h-2 cursor-ns-resize group-hover:bg-white/5 transition-colors"
                        />
                      </div>
                    );
                  })}

                  {/* Current Active Entry */}
                  {(() => {
                    if (!currentEntry) return null;
                    const dayStart = new Date(selectedDate);
                    dayStart.setHours(0, 0, 0, 0);
                    const dayEnd = new Date(selectedDate);
                    dayEnd.setHours(23, 59, 59, 999);
                    
                    if (currentEntry.startTime > dayEnd.getTime()) return null;
                    
                    const clampedStart = Math.max(currentEntry.startTime, dayStart.getTime());
                    const clampedEnd = Math.min(Date.now(), dayEnd.getTime());
                    
                    if (clampedStart >= clampedEnd) return null;
                    
                    const top = getPosition(clampedStart, currentEntry.timezone) + 48;
                    const height = getHeight(clampedStart, clampedEnd, currentEntry.timezone);
                    const activity = activities.find(a => a.id === currentEntry.activityId);
                    
                    return (
                      <div 
                        onClick={(e) => handleTaskClick(e, currentEntry, 'actual')}
                        style={{ 
                          top,
                          height,
                          backgroundColor: activity 
                            ? `color-mix(in srgb, ${activity.color.replace('bg-[', '').replace(']', '')} 80%, transparent)` 
                            : undefined,
                          borderColor: activity
                            ? activity.color.replace('bg-[', '').replace(']', '')
                            : undefined
                        }}
                        className={cn(
                          "absolute left-0 right-0 p-4 rounded-lg border-l-4 flex flex-col justify-between cursor-pointer hover:brightness-110 transition-all group",
                          !activity && "bg-white/5 border-white/40"
                        )}
                      >
                        <div className="flex justify-between items-start">
                          <div className="flex items-center gap-2">
                            <h4 className="font-headline font-bold text-xs text-white/90 truncate">
                              {currentEntry.name ? `${activity?.name}: ${currentEntry.name}` : activity?.name} (In Progress)
                            </h4>
                            <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                          </div>
                          <div className="flex items-center gap-1">
                            {notes.some(n => n.linkedId === currentEntry.id) && <FileText size={10} className="text-white/40 shrink-0" title="Has session notes" />}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                resetCurrentEntry();
                              }}
                              className="opacity-0 group-hover:opacity-100 p-1 hover:bg-white/20 rounded-md transition-all"
                            >
                              <X size={10} className="text-white/60" />
                            </button>
                          </div>
                        </div>
                        <span className="text-[8px] font-bold text-white/20 uppercase tracking-wider">
                          {new Date(currentEntry.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })} - Now
                        </span>
                      </div>
                    );
                  })()}

                  {/* Current Time Indicator Line */}
                  <div 
                    className="absolute left-0 right-0 flex items-center z-20 pointer-events-none transition-all duration-1000"
                    style={{ top: getPosition(minutesToTime(currentTimeMins)) + 48 }}
                  >
                    <div className="w-2 h-2 rounded-full bg-white -ml-1 shadow-[0_0_10px_rgba(255,255,255,0.5)]" />
                    <div className="flex-1 h-[1px] bg-white/40" />
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Week View Columns */}
            {days.map((day) => (
              <div key={day.name} className="border-l border-white/5 pt-4 px-2 relative">
                <span className="text-[9px] font-bold tracking-[0.2em] text-white/30 uppercase mb-6 block text-center">{day.name}</span>
                <div className="relative min-h-[3200px]">
                  {/* Clickable background slots */}
                  <div className="absolute inset-0 z-0 pt-12">
                    {hours.map(h => (
                      <div 
                        key={h} 
                        onClick={() => {
                          onDateChange(day.fullDate);
                          handleTimelineClick(h, 'planned');
                        }}
                        className="h-32 border-b border-white/5 hover:bg-white/[0.02] transition-colors cursor-crosshair" 
                      />
                    ))}
                  </div>

                  <div className="relative z-10">
                    {/* Session Notes Timeline Markers */}
                    {notes.filter(n => {
                      const dayStart = new Date(day.fullDate);
                      dayStart.setHours(0, 0, 0, 0);
                      const dayEnd = new Date(day.fullDate);
                      dayEnd.setHours(23, 59, 59, 999);
                      return n.timestamp >= dayStart.getTime() && n.timestamp <= dayEnd.getTime();
                    }).map(note => {
                      const top = getPosition(note.timestamp) + 48;
                      return (
                        <div
                          key={`note-marker-${note.id}`}
                          className="absolute left-0 right-0 border-t-2 border-white/20 border-dashed z-20 group pointer-events-none"
                          style={{ top }}
                        >
                          <div className="absolute left-1 -top-3 bg-surface-container-high p-1 rounded-full text-white/60 group-hover:text-white transition-colors cursor-help shadow-md pointer-events-auto">
                            <FileText size={12} />
                          </div>
                          <div className="absolute left-6 -top-2 bg-surface-container-highest text-on-surface text-xs p-2 rounded shadow-xl opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity whitespace-nowrap z-30 max-w-[150px] truncate border border-white/10">
                            {note.text}
                          </div>
                        </div>
                      );
                    })}

                    {/* Planned for this day */}
                    {getTasksForDate(plannedTasks, day.fullDate).map((task) => {
                      const activity = activities.find(a => a.id === task.activityId);
                      const top = getPosition(task.startTime, task.timezone) + 48;
                      const height = getHeight(task.startTime, task.endTime, task.timezone);
                      
                      return (
                        <div 
                          key={task.id} 
                          onClick={(e) => {
                            onDateChange(day.fullDate);
                            handleTaskClick(e, task, 'planned');
                          }}
                          style={{ 
                            top, 
                            height,
                            backgroundColor: activity ? `color-mix(in srgb, ${activity.color.replace('bg-[', '').replace(']', '')} 15%, transparent)` : undefined,
                            borderColor: activity ? activity.color.replace('bg-[', '').replace(']', '') : undefined
                          }}
                          className={cn(
                            "absolute left-0 right-0 p-1 rounded border-l-2 flex flex-col justify-start cursor-pointer hover:brightness-110 transition-all group overflow-hidden",
                            !activity && "bg-white/5 border-white/10"
                          )}
                        >
                          <div className="flex justify-between items-start">
                            <h4 className="font-headline font-bold text-[8px] text-white/90 truncate">
                              {task.name || activity?.name}
                            </h4>
                            {notes.some(n => n.linkedId === ((task as any).originalId || task.id)) && <FileText size={8} className="text-white/40 shrink-0 ml-1" />}
                          </div>
                        </div>
                      );
                    })}

                    {/* Actual for this day */}
                    {history.filter(e => {
                      const entryStart = e.startTime;
                      const entryEnd = e.endTime || Date.now();
                      const dStart = new Date(day.fullDate);
                      dStart.setHours(0, 0, 0, 0);
                      const dEnd = new Date(day.fullDate);
                      dEnd.setHours(23, 59, 59, 999);
                      return entryStart <= dEnd.getTime() && entryEnd >= dStart.getTime();
                    }).map((entry) => {
                      const activity = activities.find(a => a.id === entry.activityId);
                      const dStart = new Date(day.fullDate);
                      dStart.setHours(0, 0, 0, 0);
                      const dEnd = new Date(day.fullDate);
                      dEnd.setHours(23, 59, 59, 999);
                      const clampedStart = Math.max(entry.startTime, dStart.getTime());
                      const clampedEnd = Math.min(entry.endTime || Date.now(), dEnd.getTime());
                      const top = getPosition(clampedStart, entry.timezone) + 48;
                      const height = getHeight(clampedStart, clampedEnd, entry.timezone);
                      
                      return (
                        <div 
                          key={entry.id} 
                          onClick={(e) => {
                            onDateChange(day.fullDate);
                            handleTaskClick(e, entry, 'actual');
                          }}
                          style={{ 
                            top, 
                            height,
                            backgroundColor: activity ? `color-mix(in srgb, ${activity.color.replace('bg-[', '').replace(']', '')} 30%, transparent)` : undefined,
                            borderColor: activity ? activity.color.replace('bg-[', '').replace(']', '') : undefined
                          }}
                          className={cn(
                            "absolute left-0 right-0 p-1 rounded border-l-2 flex flex-col justify-start cursor-pointer hover:brightness-110 transition-all group overflow-hidden",
                            !activity && "bg-white/5 border-white/10"
                          )}
                        >
                          <div className="flex justify-between items-start">
                            <h4 className="font-headline font-bold text-[8px] text-white/90 truncate">{activity?.name}</h4>
                            {notes.some(n => n.linkedId === entry.id) && <FileText size={8} className="text-white/40 shrink-0 ml-1" />}
                          </div>
                        </div>
                      );
                    })}

                    {/* Current Active Entry for this day */}
                    {(() => {
                      if (!currentEntry) return null;
                      const dStart = new Date(day.fullDate);
                      dStart.setHours(0, 0, 0, 0);
                      const dEnd = new Date(day.fullDate);
                      dEnd.setHours(23, 59, 59, 999);
                      
                      if (currentEntry.startTime > dEnd.getTime()) return null;
                      
                      const clampedStart = Math.max(currentEntry.startTime, dStart.getTime());
                      const clampedEnd = Math.min(Date.now(), dEnd.getTime());
                      
                      if (clampedStart >= clampedEnd) return null;
                      
                      const top = getPosition(clampedStart, currentEntry.timezone) + 48;
                      const height = getHeight(clampedStart, clampedEnd, currentEntry.timezone);
                      const activity = activities.find(a => a.id === currentEntry.activityId);
                      
                      return (
                        <div 
                          onClick={(e) => {
                            onDateChange(day.fullDate);
                            handleTaskClick(e, currentEntry, 'actual');
                          }}
                          style={{ 
                            top,
                            height,
                            backgroundColor: activity 
                              ? `color-mix(in srgb, ${activity.color.replace('bg-[', '').replace(']', '')} 60%, transparent)` 
                              : undefined,
                            borderColor: activity
                              ? activity.color.replace('bg-[', '').replace(']', '')
                              : undefined
                          }}
                          className={cn(
                            "absolute left-0 right-0 p-1 rounded border-l-2 flex flex-col justify-start overflow-hidden cursor-pointer hover:brightness-110 transition-all group",
                            !activity && "bg-white/5 border-white/40"
                          )}
                        >
                          <div className="flex justify-between items-start">
                            <h4 className="font-headline font-bold text-[8px] text-white/90 truncate">
                              {currentEntry.name ? `${activity?.name}: ${currentEntry.name}` : activity?.name}
                            </h4>
                            <div className="flex items-center gap-1">
                              {notes.some(n => n.linkedId === currentEntry.id) && <FileText size={8} className="text-white/40 shrink-0 ml-1" />}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  resetCurrentEntry();
                                }}
                                className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-white/20 rounded-sm transition-all"
                              >
                                <X size={8} className="text-white/60" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
      </div>
      </div>

      <AnimatePresence>
        {isModalOpen && (
          <TaskModal 
            isOpen={isModalOpen}
            onClose={() => {
              setIsModalOpen(false);
              setEditingTask(null);
            }}
            onSave={handleSave}
            onDelete={handleDelete}
            initialData={editingTask?.data}
            activities={activities}
            currentActivity={currentActivity}
            settings={settings}
            type={editingTask?.type}
            notes={notes}
            onDeleteNote={onDeleteNote}
          />
        )}
      </AnimatePresence>
    </motion.main>
  );
};

const SettingsView = ({ 
  settings, 
  setSettings, 
  currentActivity, 
  activeTab, 
  setActiveTab,
  user
}: { 
  settings: AppSettings, 
  setSettings: (s: AppSettings) => void, 
  currentActivity: Activity, 
  activeTab: string, 
  setActiveTab: (t: string) => void,
  user: FirebaseUser | null,
  key?: string
}) => {
  return (
    <motion.main 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 20 }}
      className="w-full pt-12 px-4 md:px-12 min-h-screen pb-24 md:pb-20 bg-[#0A0A0A] text-white"
    >
      <div className="max-w-7xl mx-auto">
        <TopNav activeTab={activeTab} setActiveTab={setActiveTab} currentActivity={currentActivity} settings={settings} user={user} />
        
        <header className="mb-16">
          <h2 className="font-headline text-5xl font-extrabold tracking-tighter mb-4 text-white">Settings</h2>
          <p className="text-white/40 max-w-lg text-lg leading-relaxed">Customize your flow experience.</p>
        </header>

        <div className="space-y-12 max-w-2xl">
          <section className="space-y-6">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/40">Account</h3>
            <div className="p-8 bg-white/5 rounded-2xl border border-white/10 flex flex-col md:flex-row items-center justify-between gap-6">
              <div className="flex items-center gap-6">
                <div className="w-16 h-16 rounded-full bg-white/5 overflow-hidden border border-white/10 flex items-center justify-center">
                  {user?.photoURL ? (
                    <img src={user.photoURL} alt="Profile" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  ) : (
                    <User size={32} className="text-white/40" />
                  )}
                </div>
                <div>
                  <h4 className="text-xl font-bold">{user?.displayName || 'Incognito'}</h4>
                  <p className="text-sm text-white/40">{user?.email || 'Incognito Mode'}</p>
                </div>
              </div>
              <Auth user={user} />
            </div>
          </section>

          <section className="space-y-6">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/40">Active Task View</h3>
            <div className="space-y-4">
              <div className="flex items-center justify-between p-6 bg-white/5 rounded-xl border border-white/10">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-bold text-sm">Show Profile</p>
                    {!user && <span className="text-[8px] bg-white/10 px-1.5 py-0.5 rounded text-white/40 uppercase tracking-widest">Always on in Incognito</span>}
                  </div>
                  <p className="text-xs text-white/40">Display username and picture in active task view.</p>
                </div>
                <button 
                  onClick={() => setSettings({ ...settings, showProfileInActive: !settings.showProfileInActive })}
                  disabled={!user}
                  className={cn(
                    "w-12 h-6 rounded-full transition-all relative",
                    (settings.showProfileInActive || !user) ? currentActivity.color : "bg-white/10",
                    !user && "opacity-50 cursor-not-allowed"
                  )}
                >
                  <div className={cn("absolute top-1 w-4 h-4 rounded-full bg-white transition-all", (settings.showProfileInActive || !user) ? "left-7" : "left-1")} />
                </button>
              </div>

              <div className="flex items-center justify-between p-6 bg-white/5 rounded-xl border border-white/10">
                <div>
                  <p className="font-bold text-sm">Show Navigation Tabs</p>
                  <p className="text-xs text-white/40">Display top navigation tabs in active task view.</p>
                </div>
                <button 
                  onClick={() => setSettings({ ...settings, showTabsInActive: !settings.showTabsInActive })}
                  className={cn(
                    "w-12 h-6 rounded-full transition-all relative",
                    settings.showTabsInActive ? currentActivity.color : "bg-white/10"
                  )}
                >
                  <div className={cn("absolute top-1 w-4 h-4 rounded-full bg-white transition-all", settings.showTabsInActive ? "left-7" : "left-1")} />
                </button>
              </div>

              <div className="flex items-center justify-between p-6 bg-white/5 rounded-xl border border-white/10">
                <div>
                  <p className="font-bold text-sm">Show Notifications Icon</p>
                  <p className="text-xs text-white/40">Display the bell icon in active task view.</p>
                </div>
                <button 
                  onClick={() => setSettings({ ...settings, showBellInActive: !settings.showBellInActive })}
                  className={cn(
                    "w-12 h-6 rounded-full transition-all relative",
                    settings.showBellInActive ? currentActivity.color : "bg-white/10"
                  )}
                >
                  <div className={cn("absolute top-1 w-4 h-4 rounded-full bg-white transition-all", settings.showBellInActive ? "left-7" : "left-1")} />
                </button>
              </div>
            </div>
          </section>

          <section className="space-y-6">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/40">Tracking Preferences</h3>
            <div className="p-6 bg-white/5 rounded-xl border border-white/10 space-y-6">
              <div className="space-y-4">
                <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">Time Display Mode</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setSettings({ ...settings, timeDisplayMode: 'original' })}
                    className={cn(
                      "px-4 py-3 rounded-lg text-[10px] font-bold tracking-widest uppercase transition-all border",
                      settings.timeDisplayMode === 'original'
                        ? cn(currentActivity.color, "text-white border-transparent")
                        : "bg-white/5 text-white/60 border-white/10 hover:border-white/30"
                    )}
                  >
                    Original Time
                  </button>
                  <button
                    onClick={() => setSettings({ ...settings, timeDisplayMode: 'local' })}
                    className={cn(
                      "px-4 py-3 rounded-lg text-[10px] font-bold tracking-widest uppercase transition-all border",
                      settings.timeDisplayMode === 'local'
                        ? cn(currentActivity.color, "text-white border-transparent")
                        : "bg-white/5 text-white/60 border-white/10 hover:border-white/30"
                    )}
                  >
                    Local Time
                  </button>
                </div>
                <p className="text-[9px] text-white/30 italic">
                  {settings.timeDisplayMode === 'original' 
                    ? "Shows tasks at the time they were planned/completed, regardless of your current timezone." 
                    : "Converts all tasks to your current local timezone."}
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">Minimum Activity Duration</label>
                <p className="text-xs text-white/40 mb-2">Activities shorter than this will be merged into the next task if you switch. They still show while running.</p>
                <div className="flex flex-wrap gap-2">
                  {[0, 1, 5, 10, 15].map((mins) => (
                    <button
                      key={mins}
                      onClick={() => setSettings({ ...settings, minActivityDuration: mins })}
                      className={cn(
                        "px-4 py-2 rounded-lg text-xs font-bold transition-all border",
                        settings.minActivityDuration === mins
                          ? "bg-white text-black border-white"
                          : "bg-white/5 text-white/60 border-white/10 hover:border-white/30"
                      )}
                    >
                      {mins === 0 ? 'Off' : `${mins}m`}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-6 pb-12">
            <div className="flex items-center justify-between">
              <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/40">Tracking Windows</h3>
              <button 
                onClick={() => setSettings({ ...settings, trackingWindowEnabled: !settings.trackingWindowEnabled })}
                className={cn(
                  "w-12 h-6 rounded-full transition-all relative",
                  settings.trackingWindowEnabled ? currentActivity.color : "bg-white/10"
                )}
              >
                <div className={cn("absolute top-1 w-4 h-4 rounded-full bg-white transition-all", settings.trackingWindowEnabled ? "left-7" : "left-1")} />
              </button>
            </div>
            
            <p className="text-xs text-white/40 max-w-sm">
              Define time frames when tracking is active. Outside these windows, activities will auto-stop. You will be notified with a beep 10 and 5 minutes before a window ends.
            </p>

            <div className="space-y-4">
              {(settings.trackingWindows || []).map((window) => (
                <div key={window.id} className="p-6 bg-white/5 rounded-xl border border-white/10 flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <div className="flex gap-1">
                      {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, idx) => (
                        <button
                          key={idx}
                          onClick={() => {
                            const newDays = window.days.includes(idx)
                              ? window.days.filter(d => d !== idx)
                              : [...window.days, idx].sort();
                            setSettings({
                              ...settings,
                              trackingWindows: (settings.trackingWindows || []).map(w => w.id === window.id ? { ...w, days: newDays } : w)
                            });
                          }}
                          className={cn(
                            "w-8 h-8 rounded-lg text-[10px] font-bold transition-all border",
                            window.days.includes(idx)
                              ? "bg-white text-black border-white"
                              : "bg-white/5 text-white/40 border-white/10 hover:border-white/30"
                          )}
                        >
                          {day}
                        </button>
                      ))}
                    </div>
                    <button 
                      onClick={() => setSettings({ ...settings, trackingWindows: (settings.trackingWindows || []).filter(w => w.id !== window.id) })}
                      className="p-2 text-white/20 hover:text-red-400 transition-colors"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">Start Time</label>
                      <input 
                        type="time" 
                        value={window.startTime}
                        onChange={(e) => setSettings({
                          ...settings,
                          trackingWindows: (settings.trackingWindows || []).map(w => w.id === window.id ? { ...w, startTime: e.target.value } : w)
                        })}
                        className="w-full bg-white/5 border border-white/10 rounded-lg px-4 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-white/30"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">End Time</label>
                      <input 
                        type="time" 
                        value={window.endTime}
                        onChange={(e) => setSettings({
                          ...settings,
                          trackingWindows: (settings.trackingWindows || []).map(w => w.id === window.id ? { ...w, endTime: e.target.value } : w)
                        })}
                        className="w-full bg-white/5 border border-white/10 rounded-lg px-4 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-white/30"
                      />
                    </div>
                  </div>
                </div>
              ))}
              
              <button 
                onClick={() => setSettings({
                  ...settings,
                  trackingWindows: [...(settings.trackingWindows || []), { id: crypto.randomUUID(), days: [1, 2, 3, 4, 5], startTime: '09:00', endTime: '17:00' }]
                })}
                className="w-full py-4 border border-dashed border-white/10 hover:border-white/30 rounded-xl text-[10px] font-bold uppercase tracking-[0.2em] text-white/40 hover:text-white transition-all flex items-center justify-center gap-2"
              >
                <Plus size={14} />
                Add Tracking Window
              </button>
            </div>
          </section>
        </div>
      </div>
    </motion.main>
  );
};

const AnalyticsView = ({ 
  currentActivity, 
  activeTab, 
  setActiveTab, 
  history, 
  plannedTasks, 
  activities,
  currentEntry,
  settings,
  user
}: { 
  currentActivity: Activity, 
  activeTab: string, 
  setActiveTab: (t: string) => void, 
  history: TimeEntry[], 
  plannedTasks: PlannedTask[], 
  activities: Activity[],
  currentEntry: any,
  settings: AppSettings,
  user: FirebaseUser | null,
  key?: string
}) => {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const interval = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const todayStr = getLocalDateString(now);
  
  const todayHistory = history.filter(e => new Date(e.startTime).toDateString() === now.toDateString());
  
  // Include current entry in calculations
  const allTodayEntries = [...todayHistory];
  if (currentEntry && new Date(currentEntry.startTime).toDateString() === now.toDateString()) {
    allTodayEntries.push({
      ...currentEntry,
      endTime: Date.now() // Treat current entry as ending now for calculation
    });
  }

  const todayPlanned = getTasksForDate(plannedTasks, now);

  // Focus Hours (Productivity + Flow State)
  const focusActivities = activities.filter(a => a.type === 'productivity' || a.type === 'flow-state').map(a => a.id);
  const focusTimeMs = allTodayEntries
    .filter(e => focusActivities.includes(e.activityId))
    .reduce((acc, e) => acc + ((e.endTime || Date.now()) - e.startTime), 0);
  
  const totalFocusMins = Math.floor(focusTimeMs / (1000 * 60));
  const focusH = Math.floor(totalFocusMins / 60);
  const focusM = totalFocusMins % 60;
  const focusDisplay = focusH > 0 ? `${focusH}h ${focusM}m` : `${focusM}m`;

  // Daily Efficiency
  const totalPlannedMs = todayPlanned.reduce((acc, t) => {
    return acc + (t.endTime - t.startTime);
  }, 0);

  let actualOnTrackMs = 0;
  todayPlanned.forEach(task => {
    const taskStart = task.startTime;
    const taskEnd = task.endTime;
    
    allTodayEntries.forEach(entry => {
      if (entry.activityId === task.activityId) {
        const overlapStart = Math.max(taskStart, entry.startTime);
        const overlapEnd = Math.min(taskEnd, entry.endTime || Date.now());
        if (overlapStart < overlapEnd) {
          actualOnTrackMs += (overlapEnd - overlapStart);
        }
      }
    });
  });

  const efficiency = totalPlannedMs > 0 ? Math.round((actualOnTrackMs / totalPlannedMs) * 100) : 0;

  // Focus Accuracy
  const totalTrackedMs = allTodayEntries.reduce((acc, e) => acc + ((e.endTime || Date.now()) - e.startTime), 0);
  const accuracy = totalTrackedMs > 0 ? Math.round((actualOnTrackMs / totalTrackedMs) * 100) : 0;

  // Flow State Score (0-10)
  const focusHoursDecimal = focusTimeMs / (1000 * 60 * 60);
  const flowScore = Math.min(10, (focusHoursDecimal / 6 * 5) + (efficiency / 100 * 5)).toFixed(1);
  
  // Unplanned Time
  const unplannedMs = totalTrackedMs - actualOnTrackMs;
  const totalUnplannedMins = Math.round(unplannedMs / (1000 * 60));
  const unplannedH = Math.floor(totalUnplannedMins / 60);
  const unplannedM = totalUnplannedMins % 60;
  const unplannedDisplay = unplannedH > 0 ? `${unplannedH}h ${unplannedM}m` : `${unplannedM}m`;

  // Circle progress for Flow State Score
  const circumference = 2 * Math.PI * 80;
  const offset = circumference - (parseFloat(flowScore) / 10) * circumference;

  return (
    <motion.main 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="w-full pt-12 px-4 md:px-12 min-h-screen pb-24 md:pb-20"
    >
      <div className="max-w-7xl mx-auto">
        <TopNav activeTab={activeTab} setActiveTab={setActiveTab} currentActivity={currentActivity} settings={settings} user={user} />
        <header className="mb-16">
          <h2 className="font-headline text-5xl font-extrabold tracking-tighter mb-4 text-on-surface">Analytics</h2>
          <p className="text-on-surface-variant max-w-lg text-lg leading-relaxed">Deep insights into your cognitive patterns.</p>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-12">
          <div className="p-8 rounded-xl bg-surface-container-lowest border border-outline-variant/10 relative overflow-hidden group">
            <div className={cn("absolute top-0 left-0 w-1 h-full opacity-40 transition-opacity group-hover:opacity-100", currentActivity.color)} />
            <div className="flex items-center gap-3 mb-6">
              <TrendingUp className={cn(currentActivity.color.replace('bg-', 'text-'))} size={20} />
              <span className="text-xs font-bold tracking-widest uppercase text-on-surface-variant">Daily Efficiency</span>
            </div>
            <p className="text-4xl font-headline font-extrabold text-on-surface mb-2">{efficiency}%</p>
            <p className="text-sm text-on-surface-variant">Alignment with planned flow</p>
          </div>
          <div className="p-8 rounded-xl bg-surface-container-lowest border border-outline-variant/10 relative overflow-hidden group">
            <div className={cn("absolute top-0 left-0 w-1 h-full opacity-40 transition-opacity group-hover:opacity-100", currentActivity.color)} />
            <div className="flex items-center gap-3 mb-6">
              <Clock className={cn(currentActivity.color.replace('bg-', 'text-'))} size={20} />
              <span className="text-xs font-bold tracking-widest uppercase text-on-surface-variant">Focus Hours</span>
            </div>
            <p className="text-4xl font-headline font-extrabold text-on-surface mb-2">{focusDisplay}</p>
            <p className="text-sm text-on-surface-variant">Productive & Flow states</p>
          </div>
        </div>

        {/* Daily Pulse */}
        <div className="bg-[#141414] rounded-2xl p-8 border border-white/5 max-w-3xl">
          <h3 className="font-headline text-lg font-bold mb-8">Daily Pulse</h3>
          
          <div className="space-y-10">
            <div>
              <div className="flex justify-between items-center mb-4">
                <span className="text-[9px] font-bold tracking-[0.2em] text-white/30 uppercase">Focus Accuracy</span>
                <span className="text-sm font-bold">{accuracy}%</span>
              </div>
              <div className="w-full h-[2px] bg-white/5 rounded-full overflow-hidden">
                <motion.div 
                  initial={{ width: 0 }}
                  animate={{ width: `${accuracy}%` }}
                  className={cn("h-full", currentActivity.color)} 
                />
              </div>
            </div>

            <div className="bg-white/5 p-6 rounded-xl border border-white/5">
              <div className="flex justify-between items-center mb-4">
                <span className="text-[9px] font-bold tracking-[0.2em] text-white/30 uppercase">Unplanned Time</span>
                <span className="text-sm font-bold text-red-400">{unplannedDisplay}</span>
              </div>
              <p className="text-[11px] text-white/40 leading-relaxed">
                {totalUnplannedMins > 30 
                  ? "Significant time spent outside of planned activities. Review your transitions." 
                  : "Excellent adherence to your schedule. Transitions are crisp and intentional."}
              </p>
            </div>

            <div className="flex flex-col items-center py-4">
              <div className="relative w-48 h-48 flex items-center justify-center">
                <svg className="w-full h-full -rotate-90">
                  <circle 
                    cx="96" cy="96" r="80" 
                    fill="none" stroke="currentColor" strokeWidth="4"
                    className="text-white/5"
                  />
                  <motion.circle 
                    initial={{ strokeDashoffset: circumference }}
                    animate={{ strokeDashoffset: offset }}
                    cx="96" cy="96" r="80" 
                    fill="none" stroke="currentColor" strokeWidth="4"
                    strokeDasharray={circumference}
                    className={currentActivity.color.replace('bg-', 'text-')}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-5xl font-headline font-extrabold">{flowScore}</span>
                  <span className="text-[8px] font-bold tracking-[0.2em] text-white/30 uppercase mt-1">Flow State Score</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </motion.main>
  );
};

export default function App() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  
  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = localStorage.getItem('chroma-flow-settings');
    const defaults = {
      showProfileInActive: true,
      showTabsInActive: false,
      showBellInActive: false,
      userName: 'Incognito',
      userPicture: '',
      minActivityDuration: 1,
      timeDisplayMode: 'original' as const,
      trackingWindows: [
        { id: 'default-work', days: [1, 2, 3, 4, 5], startTime: '09:00', endTime: '17:00' }
      ],
      trackingWindowEnabled: false
    };

    if (saved) {
      try {
        return { ...defaults, ...JSON.parse(saved) };
      } catch (e) {
        console.error("Failed to parse settings:", e);
      }
    }
    return defaults;
  });

  // Auth State Listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsAuthReady(true);
    });
    return unsub;
  }, []);

  // Sync Settings with Firestore
  useEffect(() => {
    if (!user) {
      localStorage.setItem('chroma-flow-settings', JSON.stringify(settings));
      return;
    }

    // Listen for settings changes in Firestore
    const unsub = onSnapshot(doc(db, 'users', user.uid), (snapshot) => {
      const data = snapshot.data();
      if (data?.settings) {
        setSettings(data.settings);
      } else {
        // Initialize settings in Firestore if not present
        setDoc(doc(db, 'users', user.uid), { 
          settings,
          email: user.email,
          displayName: user.displayName,
          photoURL: user.photoURL,
          updatedAt: Date.now()
        }, { merge: true }).catch(e => handleFirestoreError(e, OperationType.WRITE, `users/${user.uid}`));
      }
    }, (error) => handleFirestoreError(error, OperationType.GET, `users/${user.uid}`));

    return unsub;
  }, [user]);

  // Update Firestore when local settings change
  const updateSettings = (newSettings: AppSettings) => {
    setSettings(newSettings);
    if (user) {
      updateDoc(doc(db, 'users', user.uid), { settings: newSettings })
        .catch(e => handleFirestoreError(e, OperationType.UPDATE, `users/${user.uid}`));
    }
  };

  const { 
    activities, 
    history, 
    plannedTasks,
    notes,
    currentActivity, 
    currentEntry, 
    switchActivity, 
    addActivity,
    updatePlannedTask,
    deletePlannedTask,
    addPlannedTask,
    updateHistoryEntry,
    deleteHistoryEntry,
    addHistoryEntry,
    updateCurrentEntry,
    resetCurrentEntry,
    addNote,
    deleteNote,
    extendSession,
    extensionUntil,
    isIndefinite,
    isInitialLoad
  } = useTimeTracker(user?.uid || null);

  const [activeTab, setActiveTab] = useState('active');
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date());

  const filteredHistory = history.filter(entry => {
    return new Date(entry.startTime).toDateString() === selectedDate.toDateString();
  });

  const filteredPlanned = getTasksForDate(plannedTasks, selectedDate);

  if (!isAuthReady || (user && isInitialLoad)) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-white flex items-center justify-center animate-pulse">
            <div className="w-6 h-6 bg-black rounded-sm" />
          </div>
          <p className="text-white/40 text-sm font-medium animate-pulse">Initializing Chroma...</p>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-surface selection:bg-secondary selection:text-on-secondary-container">
        <AnimatePresence>
          {activeTab === 'none' && ( // Hidden for all now as we move to tabs/full-width
            <motion.div
              initial={{ x: -300, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -300, opacity: 0 }}
              transition={{ type: 'spring', bounce: 0, duration: 0.4 }}
              className="fixed inset-0 z-40 pointer-events-none"
            >
              <div className="pointer-events-auto">
                <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} currentActivity={currentActivity} user={user} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        
        <AnimatePresence>
          {activeTab === 'none' && ( // Hidden for all now
            <motion.div
              initial={{ y: -100, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -100, opacity: 0 }}
              transition={{ type: 'spring', bounce: 0, duration: 0.4 }}
              className="fixed inset-0 z-30 pointer-events-none"
            >
              <div className="pointer-events-auto">
                <Header currentActivity={currentActivity} user={user} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait">
          {activeTab === 'active' && (
            <ActiveTaskView 
              key="active"
              currentActivity={currentActivity} 
              currentEntry={currentEntry}
              history={history}
              activities={activities}
              plannedTasks={plannedTasks}
              onStripClick={() => setActiveTab('calendar')}
              onSwitchClick={() => setIsSwitcherOpen(true)}
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              settings={settings}
              user={user}
              addNote={addNote}
              extendSession={extendSession}
              extensionUntil={extensionUntil}
              isIndefinite={isIndefinite}
              switchActivity={switchActivity}
            />
          )}
          {activeTab === 'calendar' && (
            <CalendarView 
              key="calendar" 
              history={history} 
              activities={activities} 
              plannedTasks={plannedTasks}
              currentEntry={currentEntry}
              currentActivity={currentActivity}
              selectedDate={selectedDate}
              onDateChange={setSelectedDate}
              onUpdatePlanned={updatePlannedTask}
              onDeletePlanned={deletePlannedTask}
              onAddPlanned={addPlannedTask}
              onUpdateHistory={updateHistoryEntry}
              onDeleteHistory={deleteHistoryEntry}
              onAddHistory={addHistoryEntry}
              updateCurrentEntry={updateCurrentEntry}
              resetCurrentEntry={resetCurrentEntry}
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              settings={settings}
              user={user}
              notes={notes}
              onDeleteNote={deleteNote}
            />
          )}
          {activeTab === 'analytics' && (
            <AnalyticsView 
              key="analytics" 
              currentActivity={currentActivity} 
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              history={history}
              plannedTasks={plannedTasks}
              activities={activities}
              currentEntry={currentEntry}
              settings={settings}
              user={user}
            />
          )}
          {activeTab === 'settings' && (
            <SettingsView 
              key="settings"
              settings={settings}
              setSettings={updateSettings}
              currentActivity={currentActivity}
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              user={user}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {isSwitcherOpen && (
            <ActivitySwitcher 
              activities={activities}
              currentActivity={currentActivity}
              onSelect={(id) => {
                switchActivity(id, settings.minActivityDuration);
                setIsSwitcherOpen(false);
              }}
              onClose={() => setIsSwitcherOpen(false)}
              onAdd={() => {
                setIsSwitcherOpen(false);
                setIsAddOpen(true);
              }}
            />
          )}
          {isAddOpen && (
            <AddActivityView 
              onAdd={addActivity}
              onClose={() => setIsAddOpen(false)}
              currentActivity={currentActivity}
            />
          )}
        </AnimatePresence>

        {/* Global Progress Heartbeat */}
        <div className={cn("fixed top-0 left-0 md:left-64 right-0 h-1 z-50 bg-opacity-30", currentActivity.color)}>
          <motion.div 
            initial={{ width: 0 }}
            animate={{ width: '66%' }}
            className={cn("h-full shadow-[0_0_10px_rgba(255,255,255,0.4)]", currentActivity.color)} 
          />
        </div>
      </div>
    </ErrorBoundary>
  );
}
