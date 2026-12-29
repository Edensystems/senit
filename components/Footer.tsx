import Link from "next/link";
import { SITE_NAME } from "@/lib/site-config";
import { LEGAL_CONFIG } from "@/lib/legal-config";
import SocialLinks from "./SocialLinks";
import ContentImage from "./ContentImage";
import { getPublicPaymentMethods } from "@/lib/website-content";
import RegionalFooterDetails from "./RegionalFooterDetails";

export default async function Footer() {
  let paymentMethods: Awaited<ReturnType<typeof getPublicPaymentMethods>> = [];
  try {
    paymentMethods = await getPublicPaymentMethods();
  } catch (error) {
    console.warn("[footer] Unable to load payment method display items:", error instanceof Error ? error.message.slice(0, 300) : String(error));
  }

  return (
    <footer className="border-t border-sd-border bg-[#0A1120] mt-12">
      {paymentMethods.length > 0 && (
        <section className="border-b border-sd-border px-4 py-6" aria-labelledby="footer-payment-methods-heading">
          <div className="mx-auto max-w-6xl text-center">
            <h2 id="footer-payment-methods-heading" className="text-sm font-bold text-white">Payment methods</h2>
            <div role="list" aria-label="Displayed payment methods" className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <div  role="listitem"  className="flex h-10 min-w-20 items-center space-x-2 rounded-lg border border-sd-border bg-white px-0">

              {paymentMethods.map((method) => (
                  <ContentImage
                    key={method.id}
                    src={method.iconUrl}
                    alt={method.name}
                    width={40}
                    height={40}
                    className="h-8 max-w-15 object-contain"
                    fallback={<span className="text-xs font-semibold text-sd-muted">{method.name}</span>}
                  />                  
                  
                
              ))}
              </div>
            </div>
            <p className="mt-3 text-xs text-sd-muted">Availability depends on your country and is confirmed at checkout.</p>
          </div>
        </section>
      )}
      <div className="max-w-6xl mx-auto px-4 py-10 grid md:grid-cols-3 gap-8 text-sm text-sd-muted">
        <div>
          <div className="font-black text-white flex items-center gap-2 mb-3"><span className="w-7 h-7 rounded-lg bg-sd-green grid place-items-center text-sd-bg text-sm">⚽</span> {SITE_NAME}</div>
          <p>Daily football predictions. Free tips + VIP predictions. Subscription unlocks all paid tips.</p>
          <div className="mt-4">
            <div className="font-semibold text-white mb-2">Follow us</div>
            <SocialLinks showNames className="flex-wrap gap-1" />
          </div>
          <p className="mt-3 text-xs">18+ Be gamble aware. Past performance does not guarantee future results. Bet responsibly.</p>
        </div>
        <div>
          <div className="font-semibold text-white mb-2">Platform</div>
          <ul className="space-y-1">
            <li><a href="#packages" className="hover:text-white">Subscription Packages</a></li>
            <li><a href="#winning" className="hover:text-white">Winning History</a></li>
            <li><Link href="/faq" className="hover:text-white">Frequently Asked Questions</Link></li>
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
            <RegionalFooterDetails />
          </ul>
        </div>
      </div>
      <div className="text-center text-xs text-sd-muted py-4 border-t border-sd-border">© {new Date().getFullYear()} {SITE_NAME}. All rights reserved.</div>
    </footer>
  );
}
