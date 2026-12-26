import { WHAT } from '@/lib/brand';
import Link from 'next/link';
import { PageHeader } from '@/components/ui';
export const metadata = { title: 'About', description: WHAT };
export default function About() {
  return <div className="wrap py-12"><PageHeader title="A club you join on your own">Wilderwyn Wildflower Club celebrates what women learn, make, visit, and finish. Our members are the Wilderwyn Wildflowers.</PageHeader>
    <div className="grid gap-10 lg:grid-cols-[1.5fr_1fr]"><div className="prose max-w-2xl text-[1.12rem]"><p>Many of us stopped collecting badges at twelve. We kept learning anyway. We taught ourselves to bake bread, change a tire, name the birds, and finally clear out the garage. Wilderwyn Wildflower Club is a place to notice that, and to have a reason to try the next thing.</p>
      <h2>Why Wildflowers?</h2><p>Wildflowers grow where they like, in their own season, and no two patches look alike. That is how our members learn. When you join, you become a Wilderwyn Wildflower. Most days we just say Wildflower.</p>
      <h2>Independent by design</h2><p>Every Wildflower joins individually and has her own account, her own badge book, and her own pace. There are no troops, no assigned leaders, and nothing you are required to attend. You can take part for years without ever going to a meetup, or you can find your closest friends at one.</p>
      <h2>What we value</h2><p><strong>Curiosity over expertise.</strong> Beginners are the point.</p><p><strong>Real accomplishment.</strong> A clean pantry counts. So does a quilt, a museum, or a fifth chord.</p><p><strong>Generosity.</strong> We share what we know, credit where it came from, and lend a hand locally.</p><p><strong>Room for everyone.</strong> Members join at any adult age. Nothing is ranked by age, and nobody is competing.</p>
      <h2>What we are not</h2><p>We are not a scouting organization and are not affiliated with one. Our badges celebrate personal achievement. They are not licenses, certifications, or medical training.</p></div>
      <aside className="grid content-start gap-4"><img src="/patches/level-legacy-keeper.webp" alt="" className="patch mx-auto w-64" /><Link href="/how-it-works" className="btn btn-forest">See how it works</Link><Link href="/guidelines" className="btn btn-quiet">Read our guidelines</Link></aside></div></div>;
}
