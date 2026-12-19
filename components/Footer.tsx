import Link from "next/link";
import { SITE_NAME } from "@/lib/site-config";
import { LEGAL_CONFIG } from "@/lib/legal-config";

export default function Footer() {
  return (
    <footer className="border-t border-sd-border bg-[#0A1120] mt-12">
      <div className="max-w-6xl mx-auto px-4 py-10 grid md:grid-cols-3 gap-8 text-sm text-sd-muted">
        <div>
          <div className="font-black text-white flex items-center gap-2 mb-3"><span className="w-7 h-7 rounded-lg bg-sd-green grid place-items-center text-sd-bg text-sm">⚽</span> {SITE_NAME}</div>
          <p>Daily football predictions. Free tips + VIP predictions. Subscription unlocks all paid tips.</p>
          <p className="mt-3 text-xs">18+ Be gamble aware. Past performance does not guarantee future results. Bet responsibly.</p>
        </div>
        <div>
          <div className="font-semibold text-white mb-2">Platform</div>
          <ul className="space-y-1">
            <li><a href="#packages" className="hover:text-white">Subscription Packages</a></li>
            <li><a href="#winning" className="hover:text-white">Winning History</a></li>
            <li><a href="/login" className="hover:text-white">Login</a></li>
            <li><a href="/register" className="hover:text-white">Register</a></li>
          </ul>
        </div>
        <div>
          <div className="font-semibold text-white mb-2">Legal & Contact</div>
          <ul className="space-y-1">
            <li><Link href="/terms-and-conditions" className="hover:text-white">Terms and Conditions</Link></li>
            <li><Link href="/privacy-policy" className="hover:text-white">Privacy Policy</Link></li>
            <li>Contact: {LEGAL_CONFIG.supportEmail}</li>
            <li>Timezone: Africa/Nairobi · Currency: KES</li>
          </ul>
        </div>
      </div>
      <div className="text-center text-xs text-sd-muted py-4 border-t border-sd-border">© {new Date().getFullYear()} {SITE_NAME}. All rights reserved.</div>
    </footer>
  );
}
