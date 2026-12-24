export const metadata = {
  title: "Privacy Policy · ConvLens",
  description: "How ConvLens handles your uploaded images and analysis results.",
};

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:py-20">
      <div className="mb-10">
        <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          Privacy Policy
        </h1>
        <p className="mt-3 text-sm text-muted">
          Last updated: {new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}
        </p>
      </div>

      <div className="max-w-none space-y-8">
        <Section title="The short version">
          <p>
            ConvLens is an open-source educational tool. We don&apos;t track you, we don&apos;t show
            ads, and we don&apos;t sell anything. A background worker processes your upload so
            you can leave and return to the analysis using its job link.
          </p>
        </Section>

        <Section title="What we process">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>Uploaded images.</strong> Images you upload for analysis are sent to
              our backend, processed by a PyTorch model, and used to generate Grad-CAM and
              feature map visualizations. The worker stores the image and job on a persistent
              volume while the job is queued or running.
            </li>
            <li>
              <strong>Generated visualizations.</strong> Output images (heatmaps, overlays,
              feature maps) are available through your job link. Anyone with that link or
              job ID can open the analysis. The worker schedules the job, original image,
              and results for deletion 24 hours after the job finishes.
            </li>
            <li>
              <strong>Daily run limit.</strong> ConvLens works without an account. We use
              your IP address to count up to 15 runs per day. The counter stores a daily
              hash of the address and a run count, separate from your job records.
              The limit resets at midnight UTC. The worker removes old counters during
              its next cleanup.
            </li>
          </ul>
        </Section>

        <Section title="This browser">
          <p>
            Your browser stores your appearance preference and links to up to 20 recent
            analyses. Each entry contains a job ID, model name, and timing information.
            ConvLens removes older entries when you use the history or run an analysis.
            After this browser receives a finished job, it uses the job’s expiry time
            to remove the link. Unopened links expire locally after seven days. Clearing site data removes this history from your browser.
          </p>
        </Section>

        <Section title="What we don't do">
          <ul className="list-disc space-y-2 pl-5">
            <li>No tracking cookies, no analytics scripts, no ad networks.</li>
            <li>No selling, sharing, or licensing of any data to third parties.</li>
            <li>No long-term storage of uploaded content.</li>
            <li>No model training on user-uploaded images.</li>
          </ul>
        </Section>

        <Section title="Logs and operational data">
          <p>
            Our hosting provider (Railway) maintains standard server logs containing IP
            addresses and request paths for security and debugging purposes. These are
            retained per Railway&apos;s own policy and are not accessible to ConvLens beyond
            standard log inspection during incident response.
          </p>
        </Section>

        <Section title="Open source">
          <p>
            ConvLens is open source under the MIT license. You can review exactly how your
            data is handled by reading the source code at{" "}
            <a href="https://github.com/AhmedKamal-41/cnn-layer-visualizer" className="underline">
              github.com/AhmedKamal-41/cnn-layer-visualizer
            </a>
            . If you prefer full control, you can self-host the entire stack with one
            <code className="mx-1 rounded bg-inset px-1 py-0.5 text-sm">docker compose up</code>
            command.
          </p>
        </Section>

        <Section title="Contact">
          <p>
            For privacy questions, open an issue at{" "}
            <a href="https://github.com/AhmedKamal-41/cnn-layer-visualizer/issues" className="underline">
              github.com/AhmedKamal-41/cnn-layer-visualizer/issues
            </a>
            .
          </p>
        </Section>
      </div>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-xl font-semibold text-ink">{title}</h2>
      <div className="mt-3 leading-relaxed text-body">{children}</div>
    </section>
  );
}
