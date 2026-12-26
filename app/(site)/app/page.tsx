import { InstallApp } from '@/components/install-app';
import { PageHeader } from '@/components/ui';
export const metadata = { title: 'Get the app', description: 'Put Wilderwyn Wildflower Club on your phone, tablet, or computer.' };
export default function App() {
  return <div className="wrap max-w-4xl py-10"><div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center"><img src="/app-icons/icon-192.png" alt="" width={120} height={120} className="h-28 w-28" /><PageHeader title="Get the app">Add Wilderwyn Wildflower Club to your home screen. It opens in its own window, and it is free. It takes almost no space, and you always have the latest version.</PageHeader></div>
    <InstallApp /><p className="mt-8 max-w-2xl text-soft">The app uses your internet connection. Your journal and photos stay in your account and are not stored on the device.</p></div>;
}
