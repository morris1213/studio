export type Session = {
  id: string;
  date: string;
  duration: number; // in minutes
  type: 'work' | 'break';
};
