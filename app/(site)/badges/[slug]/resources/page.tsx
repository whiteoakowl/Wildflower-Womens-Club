import { redirect } from 'next/navigation';
/** Everything for a badge now lives on its own page. Old links and bookmarks still work. */
export default async function Resources({ params }: { params: Promise<{ slug: string }> }) { redirect(`/badges/${(await params).slug}`); }
