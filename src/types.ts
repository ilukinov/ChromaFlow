export type ActivityType = 'productivity' | 'recharge' | 'collaboration' | 'flow-state' | 'custom';

export interface Activity {
  id: string;
  name: string;
  type: ActivityType;
  color: string; // Tailwind color class or hex
  icon: string; // Lucide icon name
  description?: string;
}

export interface TimeEntry {
  id: string;
  activityId: string;
  name?: string;
  startTime: number; // timestamp
  endTime?: number; // timestamp
  note?: string;
  timezone?: string; // e.g., "America/Los_Angeles"
}

export type RepeatType = 'never' | 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly';

export interface PlannedTask {
  id: string;
  activityId: string;
  name: string;
  startTime: number; // timestamp
  endTime: number; // timestamp
  date: string; // "YYYY-MM-DD"
  note?: string;
  timezone?: string; // e.g., "America/Los_Angeles"
  repeat?: RepeatType;
  repeatEndDate?: number | null; // timestamp
}

export interface Note {
  id: string;
  linkedId: string; // ID of the TimeEntry or PlannedTask
  text: string;
  timestamp: number;
}

export interface TrackingWindow {
  id: string;
  days: number[]; // 0-6 (Sunday-Saturday)
  startTime: string; // "HH:MM"
  endTime: string; // "HH:MM"
}

export interface AppSettings {
  showProfileInActive: boolean;
  showTabsInActive: boolean;
  showBellInActive: boolean;
  userName: string;
  userPicture: string;
  minActivityDuration: number; // in minutes
  timeDisplayMode: 'original' | 'local';
  trackingWindows: TrackingWindow[];
  trackingWindowEnabled: boolean;
}

export const DEFAULT_ACTIVITIES: Activity[] = [
  {
    id: 'deep-work',
    name: 'Deep Work',
    type: 'productivity',
    color: 'bg-[#3F51B5]',
    icon: 'Target',
    description: 'Indigo atmosphere with binaural beats. High suppression of non-critical notifications.',
  },
  {
    id: 'rest',
    name: 'Rest',
    type: 'recharge',
    color: 'bg-[#2c4d00]',
    icon: 'Moon',
    description: 'Soft Green hues. Ambient nature soundscapes and blue light filtering enabled.',
  },
  {
    id: 'meeting',
    name: 'Meeting',
    type: 'collaboration',
    color: 'bg-[#5d4037]',
    icon: 'Users',
    description: 'Warm Brown tones. Integrated calendar view and rapid note-taking interface.',
  },
  {
    id: 'creative',
    name: 'Creative',
    type: 'flow-state',
    color: 'bg-[#4a148c]',
    icon: 'Waves',
    description: 'Vibrant Purple gradients. Expansive canvas layout and inspiration discovery tools.',
  },
  {
    id: 'idle',
    name: 'Idle',
    type: 'recharge',
    color: 'bg-[#607d8b]',
    icon: 'Coffee',
    description: 'Cool Blue-Grey tones. Default state for unstructured time and breaks.',
  },
  {
    id: 'exercise',
    name: 'Exercise',
    type: 'productivity',
    color: 'bg-[#e65100]',
    icon: 'Activity',
    description: 'Energetic Orange. High-tempo focus for physical activity and workouts.',
  },
];
