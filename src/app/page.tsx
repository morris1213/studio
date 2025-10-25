import { ZenithTimerApp } from '@/components/zenith-timer-app';

export default function Home() {
  return (
    <div className="flex justify-center items-start md:items-center min-h-screen bg-background text-foreground p-2 sm:p-4">
      <ZenithTimerApp />
    </div>
  );
}
