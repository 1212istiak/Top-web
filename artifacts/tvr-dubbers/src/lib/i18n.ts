import { useEffect } from "react";
import { useLang, type Lang } from "@/hooks/use-lang";

// Every piece of fixed site text, in both languages. Episode titles, genres and
// admin-written text come from the database and are shown as they were typed.
const DICT = {
  en: {
    "nav.search": "Search donghua...",
    "nav.light": "Light",
    "nav.dark": "Dark",
    "nav.comingSoon": "Coming Soon",
    "nav.install": "Install app",
    "hero.badge": "Now Streaming — in Bangla Dub",
    "hero.watchLatest": "Watch Latest",
    "hero.upcoming": "Upcoming Episode",
    "count.title": "Next Episode Drops In",
    "count.days": "Days",
    "count.hours": "Hours",
    "count.mins": "Mins",
    "count.secs": "Secs",
    "count.soon": "Coming Soon",
    "special.sub": "Season 1 · 4K Remastered",
    "special.viewAll": "View All",
    "special.badge": "Special Episode",
    "special.fallback": "Special Collection",
    "eps.title": "All Episodes",
    "eps.all": "All",
    "eps.sortByGenre": "Sort by Genre",
    "eps.none": "No episodes found.",
    "eps.new": "NEW",
    "eps.resume": "Resume",
    "eps.episode": "EPISODE",
    "eps.ep": "EP",
    "eps.views": "views",
    "eps.prev": "Previous episode",
    "eps.next": "Next episode",
    "offline.title": "No internet",
    "offline.sub": "Waiting for your connection to come back.",
    "offline.saved": "Your saved episodes are still here.",
    "offline.continue": "Open saved site",
    "footer.about": "A passion-driven streaming hub dedicated to bringing the best Chinese animation (Donghua) to the Bengali-speaking audience.",
    "footer.leader": "Team Leader",
    "footer.artists": "Voice Artists",
    "footer.connect": "Connect With Us",
    "footer.contact": "Contact us on Telegram",
    "footer.channel": "Official Telegram Channel",
    "footer.fans": "For the Fans, by The Fans.",
    "footer.privacy": "Privacy",
    "footer.terms": "Terms",
    "footer.rights": "All Rights Reserved ©",
    "offline.pill": "Offline · showing saved episodes",
    "pwa.update": "A new version of the site is ready.",
    "pwa.refresh": "Refresh",
  },
  bn: {
    "nav.search": "ডনহুয়া খুঁজুন...",
    "nav.light": "লাইট",
    "nav.dark": "ডার্ক",
    "nav.comingSoon": "শীঘ্রই আসছে",
    "nav.install": "অ্যাপ ইনস্টল করুন",
    "hero.badge": "এখন স্ট্রিমিং — বাংলা ডাবে",
    "hero.watchLatest": "সর্বশেষ দেখুন",
    "hero.upcoming": "আসন্ন পর্ব",
    "count.title": "পরবর্তী পর্ব আসছে",
    "count.days": "দিন",
    "count.hours": "ঘণ্টা",
    "count.mins": "মিনিট",
    "count.secs": "সেকেন্ড",
    "count.soon": "শীঘ্রই আসছে",
    "special.sub": "সিজন ১ · ৪কে রিমাস্টার্ড",
    "special.viewAll": "সব দেখুন",
    "special.badge": "স্পেশাল পর্ব",
    "special.fallback": "স্পেশাল কালেকশন",
    "eps.title": "সব পর্ব",
    "eps.all": "সব",
    "eps.sortByGenre": "জনরা অনুযায়ী সাজান",
    "eps.none": "কোনো পর্ব পাওয়া যায়নি।",
    "eps.new": "নতুন",
    "eps.resume": "চালিয়ে যান",
    "eps.episode": "পর্ব",
    "eps.ep": "পর্ব",
    "eps.views": "বার দেখা হয়েছে",
    "eps.prev": "আগের পর্ব",
    "eps.next": "পরের পর্ব",
    "offline.title": "ইন্টারনেট নেই",
    "offline.sub": "আপনার সংযোগ ফিরে আসার অপেক্ষায়।",
    "offline.saved": "আপনার সেভ করা পর্বগুলো এখনও আছে।",
    "offline.continue": "সেভ করা সাইট খুলুন",
    "footer.about": "সেরা চাইনিজ অ্যানিমেশন (donghua) বাংলাভাষী দর্শকদের কাছে পৌঁছে দিতে তৈরি একটি ভালোবাসার স্ট্রিমিং হাব।",
    "footer.leader": "টিম লিডার",
    "footer.artists": "ভয়েস আর্টিস্ট",
    "footer.connect": "আমাদের সাথে থাকুন",
    "footer.contact": "টেলিগ্রামে যোগাযোগ করুন",
    "footer.channel": "অফিসিয়াল টেলিগ্রাম চ্যানেল",
    "footer.fans": "ফ্যানদের জন্য, ফ্যানদের দ্বারা।",
    "footer.privacy": "গোপনীয়তা",
    "footer.terms": "শর্তাবলী",
    "footer.rights": "সর্বস্বত্ব সংরক্ষিত ©",
    "offline.pill": "অফলাইন · সেভ করা পর্ব দেখাচ্ছে",
    "pwa.update": "সাইটের নতুন সংস্করণ প্রস্তুত।",
    "pwa.refresh": "রিফ্রেশ",
  },
} as const;

export type TextKey = keyof (typeof DICT)["en"];

export function translate(lang: Lang, key: TextKey): string {
  return DICT[lang][key] ?? DICT.en[key];
}

/** `const t = useT(); t("hero.watchLatest")` */
export function useT() {
  const [lang] = useLang();
  return (key: TextKey) => translate(lang, key);
}

/** Keeps <html lang> and the Bengali font set in step with the chosen language. */
export function useLangRoot() {
  const [lang] = useLang();
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-lang", lang);
    root.setAttribute("lang", lang === "bn" ? "bn" : "en");
  }, [lang]);
}
