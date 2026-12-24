  {(isSecureConnection || trustSeals.length > 0) && (
                          <section className="mt-10" aria-labelledby="trust-signals-heading">
                            <h2 id="trust-signals-heading" className="text-xl font-black">Trust &amp; Security</h2>
                            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                              {isSecureConnection && (
                                <div className="flex items-center gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
                                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-500/10 text-emerald-300" aria-hidden="true">
                                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
                                      <rect x="4" y="10" width="16" height="11" rx="2" />
                                      <path d="M8 10V7a4 4 0 1 1 8 0v3M12 14v3" />
                                    </svg>
                                  </span>
                                  <div>
                                    <div className="text-sm font-bold">Secure connection</div>
                                    <div className="text-xs text-sd-muted">This page is served over HTTPS.</div>
                                  </div>
                                </div>
                              )}
                              {trustSeals.map((seal) => {
                                const verificationUrl = safeExternalUrl(seal.verificationUrl);
                                const content = (
                                  <>
                                    <ContentImage
                                      src={seal.iconUrl}
                                      alt={`${seal.title} icon`}
                                      width={40}
                                      height={40}
                                      className="h-10 w-10 shrink-0 rounded-lg object-contain"
                                    />
                                    <div className="min-w-0">
                                      <div className="font-bold">{seal.title}</div>
                                      <div className="text-xs text-sd-muted">{seal.description || seal.sealType.replace(/_/g, " ").toLowerCase()}</div>
                                    </div>
                                  </>
                                );
                                return verificationUrl ? (
                                  <a key={seal.id} href={verificationUrl} target="_blank" rel="noopener noreferrer" className="flex min-w-0 items-center gap-3 rounded-xl border border-sd-border bg-sd-card p-4 hover:border-sd-green/40 focus:outline-none focus:ring-2 focus:ring-sd-green">
                                    {content}
                                    <span className="sr-only">(opens in a new tab)</span>
                                  </a>
                                ) : (
                                  <div key={seal.id} className="flex min-w-0 items-center gap-3 rounded-xl border border-sd-border bg-sd-card p-4">
                                    {content}
                                  </div>
                                );
                              })}
                            </div>
                          </section>
                        )}
                  {partners.length > 0 && (
        <section className="mt-10" aria-labelledby="partners-heading">
          <h2 id="partners-heading" className="text-xl font-black">Trusted By &amp; Our Partners</h2>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {partners.map((partner) => {
              const websiteUrl = safeExternalUrl(partner.websiteUrl);
              const content = (
                <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-sd-border bg-sd-card p-5 text-center">
                  <ContentImage
                    src={partner.logoUrl}
                    alt={`${partner.name} logo`}
                    width={160}
                    height={80}
                    className="h-16 w-full object-contain"
                    fallback={<span className="text-sm font-bold text-sd-muted">{partner.name}</span>}
                  />
                  <div className="mt-3 font-semibold">{partner.name}</div>
                  {partner.description && <p className="mt-1 text-xs text-sd-muted">{partner.description}</p>}
                </div>
              );
              return websiteUrl ? (
                <a key={partner.id} href={websiteUrl} target="_blank" rel="noopener noreferrer" aria-label={`${partner.name} website (opens in a new tab)`} className="rounded-2xl focus:outline-none focus:ring-2 focus:ring-sd-green">
                  {content}
                </a>
              ) : (
                <div key={partner.id}>{content}</div>
              );
            })}
          </div>
        </section>
      )}