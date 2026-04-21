import { useState, useEffect, useCallback, useRef } from 'react';
import { Activity, TimeEntry, PlannedTask, DEFAULT_ACTIVITIES, Note } from '../types';
import { 
  db, 
  doc, 
  setDoc, 
  collection, 
  onSnapshot, 
  query, 
  deleteDoc, 
  updateDoc,
  handleFirestoreError,
  OperationType
} from '../firebase';

const getLocalDateString = (date: Date) => {
  const year = date.getFullYear();
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const day = date.getDate().toString().padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export function useTimeTracker(userId: string | null) {
  const [activities, setActivities] = useState<Activity[]>(DEFAULT_ACTIVITIES);
  const [history, setHistory] = useState<TimeEntry[]>([]);
  const [plannedTasks, setPlannedTasks] = useState<PlannedTask[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [currentEntry, setCurrentEntry] = useState<TimeEntry | null>(null);
  const [extensionUntil, setExtensionUntil] = useState<number | null>(null);
  const [isIndefinite, setIsIndefinite] = useState(false);
  const [isInitialLoad, setIsInitialLoad] = useState(true);

  // Refs to avoid infinite loops with onSnapshot and local state
  const currentEntryRef = useRef<TimeEntry | null>(null);
  currentEntryRef.current = currentEntry;

  const historyRef = useRef<TimeEntry[]>([]);
  historyRef.current = history;

  // Sync with Firestore
  useEffect(() => {
    if (!userId) {
      // Load from local storage if no user
      const savedActivities = localStorage.getItem('chroma_activities');
      const savedHistory = localStorage.getItem('chroma_history');
      const savedPlanned = localStorage.getItem('chroma_planned');
      const savedNotes = localStorage.getItem('chroma_notes');
      const savedCurrent = localStorage.getItem('chroma_current_entry');

      if (savedActivities) {
        const parsedActivities = JSON.parse(savedActivities) as Activity[];
        const existingIds = new Set(parsedActivities.map(a => a.id));
        const missingDefaults = DEFAULT_ACTIVITIES.filter(a => !existingIds.has(a.id));
        if (missingDefaults.length > 0) {
          const updatedActivities = [...parsedActivities, ...missingDefaults];
          setActivities(updatedActivities);
          localStorage.setItem('chroma_activities', JSON.stringify(updatedActivities));
        } else {
          setActivities(parsedActivities);
        }
      }
      if (savedHistory) setHistory(JSON.parse(savedHistory));
      if (savedPlanned) setPlannedTasks(JSON.parse(savedPlanned));
      if (savedNotes) setNotes(JSON.parse(savedNotes));
      if (savedCurrent) {
        setCurrentEntry(JSON.parse(savedCurrent));
      } else {
        const newEntry: TimeEntry = {
          id: crypto.randomUUID(),
          activityId: 'idle',
          startTime: Date.now(),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
        };
        setCurrentEntry(newEntry);
      }
      
      setIsInitialLoad(false);
      return;
    }

    setIsInitialLoad(true);

    // Listen for activities
    const unsubActivities = onSnapshot(collection(db, 'users', userId, 'activities'), (snapshot) => {
      const data = snapshot.docs.map(doc => doc.data() as Activity);
      if (data.length > 0) {
        setActivities(data);
        // Check for missing default activities (like idle and exercise)
        const existingIds = new Set(data.map(a => a.id));
        DEFAULT_ACTIVITIES.forEach(async (a) => {
          if (!existingIds.has(a.id)) {
            try {
              await setDoc(doc(db, 'users', userId, 'activities', a.id), a);
            } catch (e) {
              handleFirestoreError(e, OperationType.WRITE, `users/${userId}/activities/${a.id}`);
            }
          }
        });
      } else {
        // Seed default activities if none exist
        DEFAULT_ACTIVITIES.forEach(async (a) => {
          try {
            await setDoc(doc(db, 'users', userId, 'activities', a.id), a);
          } catch (e) {
            handleFirestoreError(e, OperationType.WRITE, `users/${userId}/activities/${a.id}`);
          }
        });
      }
    }, (error) => handleFirestoreError(error, OperationType.LIST, `users/${userId}/activities`));

    // Listen for history
    const unsubHistory = onSnapshot(collection(db, 'users', userId, 'history'), (snapshot) => {
      setHistory(snapshot.docs.map(doc => doc.data() as TimeEntry));
    }, (error) => handleFirestoreError(error, OperationType.LIST, `users/${userId}/history`));

    // Listen for planned tasks
    const unsubPlanned = onSnapshot(collection(db, 'users', userId, 'plannedTasks'), (snapshot) => {
      setPlannedTasks(snapshot.docs.map(doc => doc.data() as PlannedTask));
    }, (error) => handleFirestoreError(error, OperationType.LIST, `users/${userId}/plannedTasks`));

    // Listen for notes
    const unsubNotes = onSnapshot(collection(db, 'users', userId, 'notes'), (snapshot) => {
      setNotes(snapshot.docs.map(doc => doc.data() as Note));
    }, (error) => handleFirestoreError(error, OperationType.LIST, `users/${userId}/notes`));

    // Listen for current entry (stored in user profile)
    const unsubCurrent = onSnapshot(doc(db, 'users', userId), (snapshot) => {
      const data = snapshot.data();
      if (data?.currentEntry) {
        setCurrentEntry(data.currentEntry);
      } else {
        const newEntry: TimeEntry = {
          id: crypto.randomUUID(),
          activityId: 'idle',
          startTime: Date.now(),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
        };
        setCurrentEntry(newEntry);
        setDoc(doc(db, 'users', userId), { currentEntry: newEntry }, { merge: true })
          .catch(e => handleFirestoreError(e, OperationType.WRITE, `users/${userId}`));
      }
      setIsInitialLoad(false);
    }, (error) => handleFirestoreError(error, OperationType.GET, `users/${userId}`));

    return () => {
      unsubActivities();
      unsubHistory();
      unsubPlanned();
      unsubNotes();
      unsubCurrent();
    };
  }, [userId]);

  // Local storage backup for guest mode
  useEffect(() => {
    if (!userId) {
      localStorage.setItem('chroma_activities', JSON.stringify(activities));
      localStorage.setItem('chroma_history', JSON.stringify(history));
      localStorage.setItem('chroma_planned', JSON.stringify(plannedTasks));
      localStorage.setItem('chroma_notes', JSON.stringify(notes));
      if (currentEntry) {
        localStorage.setItem('chroma_current_entry', JSON.stringify(currentEntry));
      } else {
        localStorage.removeItem('chroma_current_entry');
      }
    }
  }, [activities, history, plannedTasks, notes, currentEntry, userId]);

  const switchActivity = useCallback(async (activityId: string, minDurationMinutes: number = 0) => {
    if (currentEntryRef.current?.activityId === activityId) return;

    const now = Date.now();
    const minDurationMs = minDurationMinutes * 60 * 1000;
    let startTimeForNewEntry = now;

    // Helper to find and handle previous entry merge
    const getMergedStartTime = async (baseStartTime: number) => {
      // Find if the previous entry in history was the same activity we are switching to
      // and it ended exactly when the current "mistake" entry started
      const previousEntry = historyRef.current
        .filter(e => e.endTime === baseStartTime && e.activityId === activityId)
        .sort((a, b) => (b.endTime || 0) - (a.endTime || 0))[0];

      if (previousEntry) {
        if (userId) {
          try {
            await deleteDoc(doc(db, 'users', userId, 'history', previousEntry.id));
          } catch (e) {
            handleFirestoreError(e, OperationType.DELETE, `users/${userId}/history/${previousEntry.id}`);
          }
        } else {
          setHistory(prev => prev.filter(e => e.id !== previousEntry.id));
        }
        return previousEntry.startTime;
      }
      return baseStartTime;
    };

    const currentTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

    if (userId) {
      try {
        // Close current entry and move to history
        if (currentEntryRef.current) {
          const duration = now - currentEntryRef.current.startTime;
          if (duration >= minDurationMs) {
            const completedEntry = { 
              ...currentEntryRef.current, 
              endTime: now,
              timezone: currentEntryRef.current.timezone || currentTimezone
            };
            await setDoc(doc(db, 'users', userId, 'history', completedEntry.id), completedEntry);
          } else {
            // Assume mistake, count time towards new task
            // But check if we should merge with the entry BEFORE the current one
            startTimeForNewEntry = await getMergedStartTime(currentEntryRef.current.startTime);
          }
        }

        // Start new entry
        const newEntry: TimeEntry = {
          id: crypto.randomUUID(),
          activityId,
          startTime: startTimeForNewEntry,
          timezone: currentTimezone
        };
        await updateDoc(doc(db, 'users', userId), { currentEntry: newEntry });
      } catch (e) {
        handleFirestoreError(e, OperationType.WRITE, `users/${userId}`);
      }
    } else {
      // Local mode
      if (currentEntryRef.current) {
        const duration = now - currentEntryRef.current.startTime;
        if (duration >= minDurationMs) {
          const completedEntry = { 
            ...currentEntryRef.current, 
            endTime: now,
            timezone: currentEntryRef.current.timezone || currentTimezone
          };
          setHistory(prev => [...prev, completedEntry]);
        } else {
          startTimeForNewEntry = await getMergedStartTime(currentEntryRef.current.startTime);
        }
      }
      const newEntry: TimeEntry = {
        id: crypto.randomUUID(),
        activityId,
        startTime: startTimeForNewEntry,
        timezone: currentTimezone
      };
      setCurrentEntry(newEntry);
    }
    setExtensionUntil(null);
    setIsIndefinite(false);
  }, [userId]);

  const addActivity = useCallback(async (activity: Omit<Activity, 'id'>) => {
    const newActivity = { ...activity, id: crypto.randomUUID() };
    if (userId) {
      // Optimistically update local state
      setActivities(prev => [...prev, newActivity]);
      try {
        await setDoc(doc(db, 'users', userId, 'activities', newActivity.id), newActivity);
      } catch (e) {
        // Revert on failure
        setActivities(prev => prev.filter(a => a.id !== newActivity.id));
        handleFirestoreError(e, OperationType.WRITE, `users/${userId}/activities/${newActivity.id}`);
      }
    } else {
      setActivities(prev => [...prev, newActivity]);
    }
  }, [userId]);

  const addPlannedTask = useCallback(async (task: Omit<PlannedTask, 'id'>) => {
    const currentTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const newTask = { 
      ...task, 
      id: crypto.randomUUID(),
      timezone: task.timezone || currentTimezone
    };
    if (userId) {
      try {
        await setDoc(doc(db, 'users', userId, 'plannedTasks', newTask.id), newTask);
      } catch (e) {
        handleFirestoreError(e, OperationType.WRITE, `users/${userId}/plannedTasks/${newTask.id}`);
      }
    } else {
      setPlannedTasks(prev => [...prev, newTask]);
    }
  }, [userId]);

  const updatePlannedTask = useCallback(async (id: string, updates: Partial<PlannedTask>) => {
    if (userId) {
      try {
        await updateDoc(doc(db, 'users', userId, 'plannedTasks', id), updates);
      } catch (e) {
        handleFirestoreError(e, OperationType.UPDATE, `users/${userId}/plannedTasks/${id}`);
      }
    } else {
      setPlannedTasks(prev => prev.map(t => t.id === id ? { ...t, ...updates } : t));
    }
  }, [userId]);

  const deletePlannedTask = useCallback(async (id: string) => {
    if (userId) {
      try {
        await deleteDoc(doc(db, 'users', userId, 'plannedTasks', id));
      } catch (e) {
        handleFirestoreError(e, OperationType.DELETE, `users/${userId}/plannedTasks/${id}`);
      }
    } else {
      setPlannedTasks(prev => prev.filter(t => t.id !== id));
    }
  }, [userId]);

  const updateHistoryEntry = useCallback(async (id: string, updates: Partial<TimeEntry>) => {
    if (userId) {
      try {
        await updateDoc(doc(db, 'users', userId, 'history', id), updates);
      } catch (e) {
        handleFirestoreError(e, OperationType.UPDATE, `users/${userId}/history/${id}`);
      }
    } else {
      setHistory(prev => prev.map(e => e.id === id ? { ...e, ...updates } : e));
    }
  }, [userId]);

  const deleteHistoryEntry = useCallback(async (id: string) => {
    if (userId) {
      try {
        await deleteDoc(doc(db, 'users', userId, 'history', id));
      } catch (e) {
        handleFirestoreError(e, OperationType.DELETE, `users/${userId}/history/${id}`);
      }
    } else {
      setHistory(prev => prev.filter(e => e.id !== id));
    }
  }, [userId]);

  const updateCurrentEntry = useCallback(async (updates: Partial<TimeEntry>) => {
    if (!currentEntryRef.current) return;
    const updatedEntry = { ...currentEntryRef.current, ...updates };
    if (userId) {
      try {
        await updateDoc(doc(db, 'users', userId), { currentEntry: updatedEntry });
      } catch (e) {
        handleFirestoreError(e, OperationType.UPDATE, `users/${userId}`);
      }
    } else {
      setCurrentEntry(updatedEntry);
    }
  }, [userId]);

  const resetCurrentEntry = useCallback(async () => {
    if (!currentEntryRef.current) return;
    const newEntry: TimeEntry = {
      id: crypto.randomUUID(),
      activityId: currentEntryRef.current.activityId,
      startTime: Date.now(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
    };
    if (userId) {
      try {
        await updateDoc(doc(db, 'users', userId), { currentEntry: newEntry });
      } catch (e) {
        handleFirestoreError(e, OperationType.UPDATE, `users/${userId}`);
      }
    } else {
      setCurrentEntry(newEntry);
    }
  }, [userId]);

  const addHistoryEntry = useCallback(async (entry: Omit<TimeEntry, 'id'>) => {
    const currentTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const newEntry = { 
      ...entry, 
      id: crypto.randomUUID(),
      timezone: entry.timezone || currentTimezone
    };
    if (userId) {
      try {
        await setDoc(doc(db, 'users', userId, 'history', newEntry.id), newEntry);
      } catch (e) {
        handleFirestoreError(e, OperationType.WRITE, `users/${userId}/history/${newEntry.id}`);
      }
    } else {
      setHistory(prev => [...prev, newEntry]);
    }
  }, [userId]);

  const addNote = useCallback(async (note: Omit<Note, 'id' | 'timestamp'>) => {
    const newNote: Note = {
      ...note,
      id: crypto.randomUUID(),
      timestamp: Date.now()
    };
    if (userId) {
      try {
        await setDoc(doc(db, 'users', userId, 'notes', newNote.id), newNote);
      } catch (e) {
        handleFirestoreError(e, OperationType.WRITE, `users/${userId}/notes/${newNote.id}`);
      }
    } else {
      setNotes(prev => [...prev, newNote]);
    }
  }, [userId]);

  const extendSession = useCallback((minutes: number | 'indefinite') => {
    if (minutes === 'indefinite') {
      setIsIndefinite(true);
      setExtensionUntil(null);
    } else {
      setIsIndefinite(false);
      setExtensionUntil(Date.now() + minutes * 60 * 1000);
    }
  }, []);

  const deleteNote = useCallback(async (id: string) => {
    if (userId) {
      try {
        await deleteDoc(doc(db, 'users', userId, 'notes', id));
      } catch (e) {
        handleFirestoreError(e, OperationType.DELETE, `users/${userId}/notes/${id}`);
      }
    } else {
      setNotes(prev => prev.filter(n => n.id !== id));
    }
  }, [userId]);

  const currentActivity = activities.find(a => a.id === currentEntry?.activityId) || activities.find(a => a.id === 'idle') || activities[0];

  return {
    activities,
    history,
    plannedTasks,
    notes,
    currentEntry,
    currentActivity,
    switchActivity,
    addActivity,
    addPlannedTask,
    updatePlannedTask,
    deletePlannedTask,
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
  };
}
