"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { BarChart as BarGraph, History, Pause, Play, RotateCcw, Settings, Timer as TimerIcon } from 'lucide-react';
import { format, parseISO } from 'date-fns';

import type { Session } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import { ZenithIcon } from './icons';

const DEFAULT_WORK_MINUTES = 25;
const DEFAULT_BREAK_MINUTES = 5;

const settingsSchema = z.object({
  workDuration: z.coerce.number().min(1, "Must be at least 1 minute.").max(120),
  breakDuration: z.coerce.number().min(1, "Must be at least 1 minute.").max(60),
  notificationsEnabled: z.boolean(),
});

type SettingsForm = z.infer<typeof settingsSchema>;

export function ZenithTimerApp() {
  const [isMounted, setIsMounted] = useState(false);
  const [workDuration, setWorkDuration] = useState(DEFAULT_WORK_MINUTES);
  const [breakDuration, setBreakDuration] = useState(DEFAULT_BREAK_MINUTES);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [mode, setMode] = useState<'work' | 'break'>('work');
  const [timeLeft, setTimeLeft] = useState(workDuration * 60);
  const [isActive, setIsActive] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('timer');
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const { toast } = useToast();

  const form = useForm<SettingsForm>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      workDuration,
      breakDuration,
      notificationsEnabled,
    },
  });

  const totalDuration = useMemo(() => (mode === 'work' ? workDuration : breakDuration) * 60, [mode, workDuration, breakDuration]);
  const progress = useMemo(() => (totalDuration - timeLeft) / totalDuration, [timeLeft, totalDuration]);

  const loadState = useCallback(() => {
    try {
      const savedWork = localStorage.getItem('zenith-workDuration');
      const savedBreak = localStorage.getItem('zenith-breakDuration');
      const savedSessions = localStorage.getItem('zenith-sessions');
      const savedNotifications = localStorage.getItem('zenith-notificationsEnabled');

      const work = savedWork ? parseInt(savedWork, 10) : DEFAULT_WORK_MINUTES;
      const brake = savedBreak ? parseInt(savedBreak, 10) : DEFAULT_BREAK_MINUTES;

      setWorkDuration(work);
      setBreakDuration(brake);
      setTimeLeft(work * 60);
      if (savedSessions) setSessions(JSON.parse(savedSessions));
      if (savedNotifications) {
        const enabled = JSON.parse(savedNotifications);
        setNotificationsEnabled(enabled);
        if (enabled && Notification.permission !== 'granted') {
          Notification.requestPermission();
        }
      }
      form.reset({ workDuration: work, breakDuration: brake, notificationsEnabled: !!savedNotifications && JSON.parse(savedNotifications) });
    } catch (error) {
      console.error("Failed to load state from localStorage", error);
    }
  }, [form]);

  useEffect(() => {
    setIsMounted(true);
    loadState();
    if (typeof window !== 'undefined') {
      audioRef.current = new Audio('/alert.mp3');
    }
  }, [loadState]);

  const sendNotification = useCallback((message: string) => {
    if (notificationsEnabled && Notification.permission === 'granted') {
      new Notification('Zenith Timer', {
        body: message,
        icon: '/logo.svg',
      });
      if (audioRef.current) {
        audioRef.current.play().catch(e => console.error("Error playing sound:", e));
      }
    }
  }, [notificationsEnabled]);

  const handleSessionComplete = useCallback(() => {
    const newSession: Session = {
      id: new Date().toISOString(),
      date: new Date().toISOString(),
      duration: mode === 'work' ? workDuration : breakDuration,
      type: mode,
    };
    const updatedSessions = [newSession, ...sessions];
    setSessions(updatedSessions);
    localStorage.setItem('zenith-sessions', JSON.stringify(updatedSessions));

    const nextMode = mode === 'work' ? 'break' : 'work';
    const nextDuration = (nextMode === 'work' ? workDuration : breakDuration) * 60;
    
    sendNotification(mode === 'work' ? "Work session complete! Time for a break." : "Break's over! Time to focus.");
    
    setMode(nextMode);
    setTimeLeft(nextDuration);
    setIsActive(false);
  }, [mode, workDuration, breakDuration, sessions, sendNotification]);

  useEffect(() => {
    if (!isActive) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      return;
    }

    intervalRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          handleSessionComplete();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isActive, handleSessionComplete]);

  const toggleTimer = () => setIsActive(!isActive);

  const resetTimer = useCallback(() => {
    setIsActive(false);
    setTimeLeft((mode === 'work' ? workDuration : breakDuration) * 60);
  }, [mode, workDuration, breakDuration]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const onSubmitSettings = (values: SettingsForm) => {
    setWorkDuration(values.workDuration);
    setBreakDuration(values.breakDuration);
    setNotificationsEnabled(values.notificationsEnabled);

    if (values.notificationsEnabled && Notification.permission !== 'granted') {
      Notification.requestPermission().then(permission => {
        if (permission !== 'granted') {
          setNotificationsEnabled(false);
          form.setValue('notificationsEnabled', false);
          toast({
            title: "Notifications Blocked",
            description: "Please enable notifications in your browser settings.",
            variant: "destructive",
          });
        }
      });
    }
    
    localStorage.setItem('zenith-workDuration', String(values.workDuration));
    localStorage.setItem('zenith-breakDuration', String(values.breakDuration));
    localStorage.setItem('zenith-notificationsEnabled', JSON.stringify(values.notificationsEnabled));

    if (mode === 'work') setTimeLeft(values.workDuration * 60);
    if (mode === 'break') setTimeLeft(values.breakDuration * 60);
    setIsActive(false);
    setSettingsOpen(false);
    toast({ title: "Settings saved!", });
  };
  
  const stats = useMemo(() => {
    const totalFocusTime = sessions.filter(s => s.type === 'work').reduce((acc, s) => acc + s.duration, 0);
    const completedWorkSessions = sessions.filter(s => s.type === 'work').length;
    const averageBreakLength = sessions.filter(s => s.type === 'break').length > 0 ? sessions.filter(s => s.type === 'break').reduce((acc, s) => acc + s.duration, 0) / sessions.filter(s => s.type === 'break').length : 0;
    
    const dailyFocus = sessions.reduce((acc, session) => {
      if (session.type === 'work') {
        const day = format(parseISO(session.date), 'yyyy-MM-dd');
        acc[day] = (acc[day] || 0) + session.duration;
      }
      return acc;
    }, {} as Record<string, number>);

    const chartData = Object.entries(dailyFocus)
      .map(([date, minutes]) => ({ date: format(parseISO(date), 'MMM d'), minutes }))
      .slice(0, 7)
      .reverse();

    return { totalFocusTime, completedWorkSessions, averageBreakLength, chartData };
  }, [sessions]);


  if (!isMounted) {
    return null;
  }

  const CIRCLE_RADIUS = 130;
  const CIRCLE_CIRCUMFERENCE = 2 * Math.PI * CIRCLE_RADIUS;

  return (
    <Card className="w-full max-w-md mx-auto shadow-2xl shadow-primary/10 border-primary/20">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <div className="flex items-center gap-2">
          <ZenithIcon className="h-8 w-8 text-primary" />
          <CardTitle className="text-2xl font-bold">Zenith Timer</CardTitle>
        </div>
        <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon"><Settings className="h-5 w-5" /></Button>
          </SheetTrigger>
          <SheetContent>
            <SheetHeader>
              <SheetTitle>Settings</SheetTitle>
              <SheetDescription>Customize your Zenith Timer experience.</SheetDescription>
            </SheetHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmitSettings)} className="space-y-6 pt-6">
                <FormField control={form.control} name="workDuration" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Work Duration (minutes)</FormLabel>
                    <FormControl><Input type="number" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="breakDuration" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Break Duration (minutes)</FormLabel>
                    <FormControl><Input type="number" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="notificationsEnabled" render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                    <div className="space-y-0.5">
                      <FormLabel>Enable Notifications</FormLabel>
                    </div>
                    <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                  </FormItem>
                )} />
                <Button type="submit" className="w-full bg-primary hover:bg-primary/90 text-primary-foreground">Save</Button>
              </form>
            </Form>
          </SheetContent>
        </Sheet>
      </CardHeader>
      <CardContent>
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="timer"><TimerIcon className="h-4 w-4 mr-1"/>Timer</TabsTrigger>
            <TabsTrigger value="history"><History className="h-4 w-4 mr-1"/>History</TabsTrigger>
            <TabsTrigger value="stats"><BarGraph className="h-4 w-4 mr-1"/>Stats</TabsTrigger>
          </TabsList>
          
          <TabsContent value="timer" className="pt-6">
            <div className="relative flex justify-center items-center w-full aspect-square">
              <svg className="absolute inset-0" viewBox="0 0 300 300">
                <circle cx="150" cy="150" r={CIRCLE_RADIUS} stroke="hsl(var(--muted))" strokeWidth="12" fill="none" />
                <circle
                  cx="150"
                  cy="150"
                  r={CIRCLE_RADIUS}
                  stroke="hsl(var(--primary))"
                  strokeWidth="12"
                  fill="none"
                  strokeLinecap="round"
                  transform="rotate(-90 150 150)"
                  strokeDasharray={CIRCLE_CIRCUMFERENCE}
                  strokeDashoffset={CIRCLE_CIRCUMFERENCE * (1 - progress)}
                  className="transition-all duration-1000 ease-linear"
                />
              </svg>
              <div className="text-center z-10">
                <p className="text-6xl font-bold tracking-tighter">{formatTime(timeLeft)}</p>
                <p className="text-lg text-muted-foreground uppercase tracking-widest">{mode}</p>
              </div>
            </div>
            <div className="mt-6 flex justify-center gap-4">
              <Button onClick={toggleTimer} size="lg" className="w-32 bg-primary hover:bg-primary/90 text-primary-foreground">
                {isActive ? <Pause className="mr-2 h-5 w-5"/> : <Play className="mr-2 h-5 w-5"/>}
                {isActive ? 'Pause' : 'Start'}
              </Button>
              <Button onClick={resetTimer} variant="outline" size="lg"><RotateCcw className="h-5 w-5" /></Button>
            </div>
          </TabsContent>
          
          <TabsContent value="history" className="pt-6 max-h-[420px] overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Duration</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sessions.length > 0 ? sessions.map(s => (
                  <TableRow key={s.id}>
                    <TableCell>{format(parseISO(s.date), 'MMM d, h:mm a')}</TableCell>
                    <TableCell className="capitalize">{s.type}</TableCell>
                    <TableCell className="text-right">{s.duration} min</TableCell>
                  </TableRow>
                )) : (
                  <TableRow><TableCell colSpan={3} className="text-center">No sessions yet.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </TabsContent>
          
          <TabsContent value="stats" className="pt-6 space-y-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Total Focus</CardTitle></CardHeader>
                <CardContent><p className="text-2xl font-bold">{stats.totalFocusTime} min</p></CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Sessions Done</CardTitle></CardHeader>
                <CardContent><p className="text-2xl font-bold">{stats.completedWorkSessions}</p></CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Avg. Break</CardTitle></CardHeader>
                <CardContent><p className="text-2xl font-bold">{stats.averageBreakLength.toFixed(1)} min</p></CardContent>
              </Card>
            </div>
            <Card>
              <CardHeader>
                <CardTitle>Daily Focus</CardTitle>
                <CardDescription>Focus time over the last 7 days.</CardDescription>
              </CardHeader>
              <CardContent>
                <ChartContainer config={{}} className="h-[150px] w-full">
                  <BarChart data={stats.chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} fontSize={12} />
                    <YAxis tickLine={false} axisLine={false} tickMargin={8} fontSize={12} unit="m" />
                    <ChartTooltip cursor={false} content={<ChartTooltipContent indicator="dot" />} />
                    <Bar dataKey="minutes" fill="hsl(var(--primary))" radius={4} />
                  </BarChart>
                </ChartContainer>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
