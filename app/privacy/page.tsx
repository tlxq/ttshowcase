import type { Metadata } from "next";
import Link from "next/link";
import { pageTitle } from "@/head/head";
import { posterFont } from "@/look/posterFont";
import { TlxqMark } from "@/look/TlxqMark";
import "./privacy.css";

export const metadata: Metadata = {
  title: pageTitle("Privacy"),
  description: "What ttdevs.com keeps from the mail form and the wall's tags, and what it doesn't.",
  alternates: { canonical: "https://ttdevs.com/privacy" },
};

/** What the site keeps (Tom's words 11-24; rewritten 11-30 after the launch audit: retention, who, why, rights), opened by the small "privacy" beside every Send (the mail forms and the tag tool).
 * Each line says what the code does: api/contact.ts, api/tags.ts, tools/tags/schema.sql, vercel.json's CSP. Same look as the 404. */
export default function Privacy() {
  return (
    <main className={`lk lk-missing lk-privacy ${posterFont}`}>
      <TlxqMark className="lk-missing-mark" />
      <h1 className="lk-privacy-title">Privacy</h1>
      <section>
        <h2>Who keeps it</h2>
        <p>
          Me, Tom Larsson, in Sweden. Questions about your data:{" "}
          <a href="mailto:privacy@ttdevs.com">privacy@ttdevs.com</a>.
        </p>
      </section>
      <section>
        <h2>Your message</h2>
        <p>
          The form sends your name, email and message to my inbox through Resend. This site keeps
          none of it. I keep the mail as long as I need it to answer you.
        </p>
      </section>
      <section>
        <h2>Your tag</h2>
        <p>
          The site keeps your drawing, the name you give, its spot on the wall, a random id your
          browser makes and your address, scrambled. Others see the tag once I approve it. A tag I
          don&apos;t approve within 30 days is deleted. An approved tag stays until I or you take it
          down.
        </p>
      </section>
      <section>
        <h2>Robots</h2>
        <p>
          Your scrambled address counts your sends for one day. If I block a tag&apos;s sender, its
          browser id and scrambled address are kept 30 days.
        </p>
      </section>
      <section>
        <h2>Why</h2>
        <p>
          To show your tag and answer your message, and to keep robots out. That&apos;s my
          legitimate interest (GDPR article 6.1 f).
        </p>
      </section>
      <section>
        <h2>Who else sees it</h2>
        <p>
          Vercel runs the site, Neon keeps the tags, Resend carries the mail, jsDelivr serves the 3D
          code and GitHub the live numbers. Some of them are in the USA, under the EU&apos;s
          agreements for that. No tracking, no ads.
        </p>
      </section>
      <section>
        <h2>Your rights</h2>
        <p>
          You can ask to see your data, have it changed or deleted, or object:{" "}
          <a href="mailto:privacy@ttdevs.com">privacy@ttdevs.com</a>. You can also complain to IMY,
          the Swedish data protection authority (<a href="https://www.imy.se">imy.se</a>).
        </p>
      </section>
      <Link className="lk-missing-back" href="/">
        Back to the start
      </Link>
    </main>
  );
}
