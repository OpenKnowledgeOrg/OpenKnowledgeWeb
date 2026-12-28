import { useEffect, type ReactNode } from "react";
import { BrandMark } from "../Home";
import { FeedbackButton } from "../feedback/Feedback";

function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="space-y-3 scroll-mt-20">
      <h2 className="type-h3 text-ink">{title}</h2>
      {children}
    </section>
  );
}

const listClass = "list-disc pl-5 space-y-2";
const PRIVACY_EMAIL = "hello@openknowledgehub.app";

export function PrivacyPage() {
  useEffect(() => {
    document.title = "Privacy & Terms — OpenKnowledge";
    if (location.hash === "#terms") {
      document.getElementById("terms")?.scrollIntoView({ behavior: "instant" });
    }
  }, []);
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
            <p>
              This page explains which personal data OpenKnowledge processes, followed by our{" "}
              <a href="#terms" className="text-ink underline">terms of use</a>. Last updated: 27 December 2026.
            </p>
          </div>

          <Section title="Who is responsible">
            <p>OpenKnowledge is a search for scholarly papers, run by:</p>
            <address className="not-italic text-ink">
              OpenKnowledge Team
              <br />
              Zurich, Switzerland
            </address>
            <p>
              For privacy requests, write to{" "}
              <a href={`mailto:${PRIVACY_EMAIL}`} className="text-ink underline">{PRIVACY_EMAIL}</a>.
            </p>
          </Section>

          <Section title="What we process and why">
            <ul className={listClass}>
              <li>
                <strong className="text-ink">Your search and BibTeX imports.</strong> We use your search text, filters
                and, if you import a BibTeX file, the paper titles, identifiers, publication years and first-author
                names in that file to find matching papers. The search database keeps a performance record of its most
                demanding searches. It contains the search text but not your IP address, and is deleted after about a
                week.
              </li>
              <li>
                <strong className="text-ink">Your IP address.</strong> We use it to deliver the page and to limit how
                many requests one visitor can make. Our app keeps it in memory only and does not write it to its logs.
              </li>
              <li>
                <strong className="text-ink">Technical logs.</strong> For each request we log the time, the type of
                request, the result and the duration, but not your IP address or search text. For a small sample of
                requests, Google Cloud also records technical details such as the address of the page, but not your
                search text. When you sign in, and when some library requests fail, the log also gets our ID of your
                account. If a saved item no longer fits our format, the log gets that ID and the ID of the item. We keep all of this for 30 days to find and fix faults.
              </li>
              <li>
                <strong className="text-ink">Your account, if you have one.</strong> Our sign-in provider WorkOS keeps
                your email address and, depending on how you sign in, details such as your name, until we delete your
                account there. Apart from your library, your Zotero records and feedback you link to it, our own database
                keeps only your WorkOS user ID, our own ID and a few dates, such as your last sign-in. When you ask us
                to delete your account, we delete your account entry, library and linked feedback, and remove your account at WorkOS.
                We delete our database entry within 30 days after an account is removed. When you sign out, we also keep
                the ID of that session for at least 15 days, so that nobody can use it again.
              </li>
              <li>
                <strong className="text-ink">Your library, if you use it.</strong> We store the papers, folders and
                searches you save and the notes you write with your account, so that you find them again. You can
                delete them at any time. Otherwise we delete them together with our entry for your account. The page
                addresses of library requests contain IDs of papers, folders and saved searches, and those of requests
                for author pages the author&rsquo;s ID, but never your notes or search text. These addresses can be part
                of the technical details that Google Cloud records and of Cloudflare&rsquo;s security records, both
                described on this page.
              </li>
              <li>
                <strong className="text-ink">Zotero, if you send papers there.</strong> If you choose to stay connected
                to Zotero, we store an encrypted access key and your Zotero user ID until you disconnect. We send the
                citations and notes you choose, and keep a list of what we sent or tried to send, with your Zotero
                user ID, until your account is deleted, to avoid duplicates. Deleting your account deletes our copy of
                the key, but not the key at Zotero. Disconnect first, or remove the key on zotero.org.
              </li>
              <li>
                <strong className="text-ink">Authors of papers.</strong> The search shows the names of authors with
                their papers. They come from Semantic Scholar and stay in our database as long as the paper does.
                An author&rsquo;s page lists the papers that Semantic Scholar groups under the same author ID.
              </li>
              <li>
                <strong className="text-ink">Feedback, if you send it.</strong> We keep the topic, your message, the
                page and the details the form shows before you send it, such as a search you choose to include, and
                your email address only if you enter one, for 365 days. We use it to fix problems and to answer you.
                Only our team can read it. If you include an error reference, we can use it to find the log entry of
                that error. We link feedback to your account only if you tick that we may contact you about it. Then we
                answer at your account&rsquo;s email address, and deleting your account deletes the feedback too.
              </li>
            </ul>
            <p>
              Deleted accounts, library entries and expired feedback also stay in our database backups for about 8 days
              until those backups expire.
            </p>
            <p>
              <strong className="text-ink">Legal bases under the GDPR:</strong> We process your account and library, and
              send papers to Zotero when you ask us to, to provide the service you signed in for (Art. 6(1)(b)).
              Delivering and protecting the site (IP address, technical logs), answering searches and BibTeX matches, handling feedback (including an optional email
              address you enter so we can reply) and showing the names and pages of paper authors rest on our legitimate
              interest in running a useful, accurate and secure search for scholarly papers (Art. 6(1)(f)). If you are
              signed in and tick that we may contact you about feedback, linking your account rests on your consent
              (Art. 6(1)(a)), which you can withdraw at any time by writing to{" "}
              <a href={`mailto:${PRIVACY_EMAIL}`} className="text-ink underline">{PRIVACY_EMAIL}</a> (withdrawing does
              not affect processing before withdrawal).
            </p>
          </Section>

          <Section title="In your browser">
            <p>
              Searching without an account sets no cookies. Signing in sets two, which it cannot work without:
            </p>
            <ul className={listClass}>
              <li>
                <strong className="text-ink">__Host-ok_login</strong> makes sure that a sign-in ends in the browser
                where it started. It lasts up to 10 minutes.
              </li>
              <li>
                <strong className="text-ink">__Host-ok_session</strong> keeps you signed in until you close your
                browser, or for up to 14 days after you sign in if you choose “Keep me signed in”. Signing out here
                removes it.
              </li>
            </ul>
            <p>
              Both are encrypted. Only if you connect Zotero, we set up to two more, also encrypted: one for up to 10
              minutes while you connect, and, unless you stay connected, one that holds the access key for up to 60
              minutes. We use no cookies for statistics or advertising. You can block cookies in your
              browser, but then you cannot sign in.
              The sign-in page belongs to WorkOS, which sets its own cookies there to sign you in and to keep out
              bots. You connect Zotero on zotero.org, which sets its own cookies too. If we cannot confirm that you
              were signed out, your browser also remembers that until the page has loaded again. While you sign in, it
              keeps your search, the selected paper and a finished BibTeX import until you return or close the tab.
            </p>
            <p>
              Your search and the selected paper are in the page address after the “#”, so they appear in your browser
              history and in links you share. Your browser remembers if you choose light or dark mode.
            </p>
          </Section>

          <Section title="Who receives data">
            <ul className={listClass}>
              <li>
                <strong className="text-ink">Cloudflare (USA)</strong> passes all traffic between you and us through
                its worldwide network and protects us against attacks. It can see your IP address and what you
                send and receive, such as your search text and your library. For up to 31 days it keeps security records
                with the IP addresses and page addresses of requests, but not search text or notes.
              </li>
              <li>
                <strong className="text-ink">Google Cloud (Google, USA)</strong> runs our servers and the search
                database in the Netherlands.
              </li>
              <li>
                <strong className="text-ink">WorkOS (USA)</strong> runs the sign-in and sends the emails for it. It
                also sees your IP address and browser when you sign in or out. Google, GitHub or Apple take part only
                if you choose to sign in with them.
              </li>
              <li>
                <strong className="text-ink">Zotero (Corporation for Digital Scholarship, USA)</strong> gets the
                citations and notes you send there, and sees your IP address when you connect on zotero.org. Its own{" "}
                <a href="https://www.zotero.org/support/privacy" className="text-ink underline">privacy policy</a>{" "}
                applies to your Zotero account.
              </li>
              <li>
                <strong className="text-ink">GitHub (USA)</strong> also hosts the preview at
                openknowledgeorg.github.io and logs the IP addresses of its visitors. The preview sends no searches.
              </li>
            </ul>
            <p>
              Data can therefore reach the USA and, through Cloudflare, other countries. Cloudflare, Google and GitHub
              are certified under the EU-US and Swiss-US Data Privacy Frameworks. For WorkOS, and for Cloudflare in
              other countries, the EU standard contractual clauses apply (with Swiss FADP adaptations for WorkOS). You
              find them in the data processing terms of{" "}
              <a href="https://workos.com/legal/dpa" className="text-ink underline">WorkOS</a> and{" "}
              <a href="https://www.cloudflare.com/cloudflare-customer-dpa/" className="text-ink underline">Cloudflare</a>.
              Papers and notes go to Zotero in the USA only when you send them.
            </p>
          </Section>

          <Section title="Your rights">
            <p>
              You can ask us at{" "}
              <a href={`mailto:${PRIVACY_EMAIL}`} className="text-ink underline">{PRIVACY_EMAIL}</a>{" "}
              for access to your data, a copy in a common format, correction, deletion or restriction, or to withdraw
              consent you have given. We store a search with your account only if you save it in your library or send it
              with feedback that you link to your account, and with your email address only if you send it with feedback
              and enter your address. Otherwise we do not store searches together with an IP address, a name or an
              account, so we usually cannot tell which ones are yours.
            </p>
            <div className="ok-recessed rounded-2xl p-4 space-y-1.5">
              <h3 className="text-sm font-semibold text-ink">Right to object (Art. 21 GDPR)</h3>
              <p className="text-sm">
                You have the right to object at any time, on grounds relating to your particular situation, to
                processing based on our legitimate interest (Art. 6(1)(f) GDPR), including author pages. Write to{" "}
                <a href={`mailto:${PRIVACY_EMAIL}`} className="text-ink underline">{PRIVACY_EMAIL}</a>{" "}
                and we will stop unless we have compelling legitimate grounds or need the data for legal claims.
              </p>
            </div>
            <p>
              You can also complain to a data protection authority, for example the Federal Data Protection and
              Information Commissioner (FDPIC) in Switzerland or the authority where you live in the EU.
            </p>
          </Section>

          <Section id="terms" title="Terms of use">
            <p>
              OpenKnowledge provides a free scholarly paper search and, for invited accounts, a personal library for
              saving papers, folders, searches and notes.
            </p>
            <ul className={listClass}>
              <li>
                <strong className="text-ink">Accounts.</strong> Accounts are personal and issued by invitation. Keep
                your sign-in secure and do not share access.
              </li>
              <li>
                <strong className="text-ink">Acceptable use.</strong> Do not abuse, scrape at disruptive rates, or try
                to bypass security limits. Please do not enter sensitive personal data (such as health or patient data)
                in notes or feedback.
              </li>
              <li>
                <strong className="text-ink">Early version and data sources.</strong> Paper metadata comes from
                third-party scholarly sources such as Semantic Scholar and may be incomplete or contain errors.
                OpenKnowledge is an early research platform provided as-is; we may change, pause or end features at any
                time.
              </li>
              <li>
                <strong className="text-ink">Leaving.</strong> You can export your library while you are signed in and
                ask us to delete your account at{" "}
                <a href={`mailto:${PRIVACY_EMAIL}`} className="text-ink underline">{PRIVACY_EMAIL}</a>.
              </li>
            </ul>
          </Section>
        </div>
      </main>
      <FeedbackButton />
    </>
  );
}
