import { useEffect, type ReactNode } from "react";
import { BrandMark } from "../Home";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="type-h3 text-ink">{title}</h2>
      {children}
    </section>
  );
}

const listClass = "list-disc pl-5 space-y-2";

export function PrivacyPage() {
  useEffect(() => { document.title = "Privacy — OpenKnowledge"; }, []);
  return (
    <>
      <header className="home-frosted-nav sticky top-0 z-40 px-4 sm:px-8 h-16 flex items-center">
        <a href={import.meta.env.BASE_URL} className="flex items-center gap-2.5">
          <BrandMark />
          <span className="font-display font-bold text-base text-ink tracking-tight">OpenKnowledge</span>
        </a>
      </header>
      <main className="flex-1 home-hero-wash">
        <div className="max-w-3xl mx-auto px-4 sm:px-8 pt-12 pb-16 space-y-10 text-base text-sec leading-relaxed">
          <div className="space-y-3">
            <h1 className="type-hero-display text-ink">Privacy</h1>
            <p>This page explains which personal data OpenKnowledge processes. Last updated: 23 December 2026.</p>
          </div>

          <Section title="Who is responsible">
            <p>
              OpenKnowledge is a search for scholarly papers, run by the OpenKnowledge Team in Zurich, Switzerland. We
              do not have a contact address for privacy requests yet.
            </p>
          </Section>

          <Section title="What we process and why">
            <ul className={listClass}>
              <li>
                <strong className="text-ink">Your search.</strong> We use your search text and filters to find papers.
                The search database keeps a performance record of its most demanding searches. It contains the search
                text but not your IP address, and is deleted after about a week.
              </li>
              <li>
                <strong className="text-ink">Your IP address.</strong> We use it to deliver the page and to limit how
                many requests one visitor can make. Our app keeps it in memory only and does not write it to its logs.
              </li>
              <li>
                <strong className="text-ink">Technical logs.</strong> For each request we log the time, the type of
                request, the result and the duration, but not your IP address or search text. For a small sample of
                requests, Google Cloud also records technical details such as the address of the page, but not your
                search text. We keep both for 30 days to find and fix faults.
              </li>
              <li>
                <strong className="text-ink">Authors of papers.</strong> The search shows the names of authors with
                their papers. They come from Semantic Scholar and stay in our database as long as the paper does.
              </li>
            </ul>
            <p>
              The legal basis under the GDPR is our legitimate interest in running a working and secure search for
              scholarly papers (Art. 6(1)(f)).
            </p>
          </Section>

          <Section title="In your browser">
            <p>
              We set no cookies. Your search is part of the page address after the “#”, so it appears in your browser
              history and in links you share.
            </p>
          </Section>

          <Section title="Who receives data">
            <ul className={listClass}>
              <li>
                <strong className="text-ink">Cloudflare (USA)</strong> passes all traffic between you and us through
                its worldwide network and protects us against attacks. It can see your IP address and your search text.
                For up to 31 days it keeps security records with the IP addresses and page addresses of requests, but
                not search text.
              </li>
              <li>
                <strong className="text-ink">Google Cloud (Google, USA)</strong> runs our servers and the search
                database in the Netherlands.
              </li>
              <li>
                <strong className="text-ink">GitHub (USA)</strong> hosts only the preview at
                openknowledgeorg.github.io and logs the IP addresses of its visitors. The preview sends no searches.
              </li>
            </ul>
            <p>
              Data can therefore reach the USA and, through Cloudflare, other countries. The data processing terms of
              Cloudflare and Google cover this with the EU standard contractual clauses or a recognised data protection
              framework.
            </p>
          </Section>

          <Section title="Your rights">
            <p>
              You can ask us for access to your data, a copy, correction, deletion or restriction, and you can object
              to its use. We do not store searches together with an IP address or a name, so we usually cannot tell
              which ones are yours.
            </p>
            <p>
              You can also complain to a data protection authority, for example the Federal Data Protection and
              Information Commissioner (FDPIC) in Switzerland or the authority where you live in the EU.
            </p>
          </Section>
        </div>
      </main>
    </>
  );
}
