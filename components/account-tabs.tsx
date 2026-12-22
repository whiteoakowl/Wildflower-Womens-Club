import { Tabs } from './ui';
export const AccountTabs = ({ current }: { current: string }) => <Tabs current={current} items={[['/account', 'Profile'], ['/account/membership', 'Membership'], ['/account/orders', 'Orders'], ['/account/notifications', 'Notifications'], ['/account/dashboard', 'Dashboard'], ['/account/security', 'Sign-in and security']]} />;
