import { Flag } from 'lucide-react';
import { ActionForm, Submit } from './ui/forms';
import { Select } from './ui';
import { reportContent } from '@/lib/actions/member';
export const REASONS: [string, string][] = [['spam', 'Spam'], ['harassment', 'Harassment'], ['unsafe_advice', 'Unsafe advice'], ['privacy', 'Shares private information'], ['off_topic', 'Off topic'], ['other', 'Something else']];
export function ReportForm({ target, id }: { target: 'post_id' | 'comment_id' | 'member_id'; id: string }) {
  return <details className="group"><summary className="inline-flex items-center gap-1.5 text-soft hover:text-plum"><Flag size={16} aria-hidden />Report</summary><ActionForm action={reportContent} className="card mt-2 grid w-full max-w-sm gap-3 p-4"><input type="hidden" name="target" value={target} /><input type="hidden" name="id" value={id} /><Select name="reason" label="Reason" placeholder="Choose a reason" options={REASONS} required /><textarea name="details" className="input min-h-20" placeholder="Anything we should know" aria-label="Details" maxLength={2000} /><Submit className="btn btn-quiet btn-sm">Send report</Submit></ActionForm></details>;
}
