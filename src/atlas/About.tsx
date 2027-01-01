import { useEffect, useRef, useState } from 'react';
import { IconClose } from './icons';
import { SITE } from './site';
import { useAtlas } from './store';

const A = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer">
    {children}
  </a>
);

/** About, disclaimer, sources & licences. Opens as a modal dialog; #about links straight to it. */
export function About({ open, onClose, onTour }: { open: boolean; onClose: () => void; onTour: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="atlas-about"
      aria-labelledby="about-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose(); // click on the backdrop
      }}
    >
      <div className="atlas-about-inner">
        <div className="atlas-about-head">
          <h2 id="about-title">About this atlas</h2>
          <button className="atlas-icon-btn" onClick={onClose} aria-label="Close">
            <IconClose />
          </button>
        </div>
        <button className="atlas-btn-tonal atlas-about-tour" onClick={onTour}>
          New here? Take the 1-minute tour
        </button>

        <section>
          <h3>A free, non-profit learning tool</h3>
          <p>
            {SITE.name} is a free, non-commercial project made by a dental student to help dental students picture the
            anatomy of the head and jaws in 3D. There are no fees, no ads and no accounts.
          </p>
        </section>

        <section>
          <h3>Read as pages</h3>
          <p>
            Every structure also has its own page to read, print or share: <a href="/anatomy/">all structures A–Z</a>,{' '}
            <a href="/teeth/">tooth numbering chart (FDI, Universal, Palmer)</a> and{' '}
            <a href="/anatomy/landmarks/">bony landmarks</a>.
          </p>
        </section>

        <section className="atlas-about-warn">
          <h3>Not medical advice</h3>
          <p>
            This atlas is for <strong>education only</strong>. It is not a clinical guideline and must not be used to plan
            or perform treatment on patients. It may contain errors and simplifications, and real anatomy varies between
            people. Always rely on your textbooks, your teachers and supervised clinical training.
          </p>
        </section>

        <section>
          <h3>How the 3D model was made</h3>
          <ul>
            <li>
              The anatomy comes from the open 3D atlas <strong>Z-Anatomy</strong>, which is based on{' '}
              <strong>BodyParts3D</strong> (models built from a scanned human body).
            </li>
            <li>
              Some nerves are missing from that data and were added for this atlas: the greater palatine and nasopalatine
              nerves follow their companion arteries; the posterior, middle and anterior superior alveolar and the lesser
              palatine nerves and the pterygomandibular raphe are drawn <strong>schematically</strong>, and the lingual
              nerve was redrawn in front of the inferior alveolar nerve. These are marked “Schematic path” in the app.
            </li>
            <li>
              Wisdom teeth (third molars) are not in the data either: they are scaled copies of the second molars placed
              one tooth further back, marked “Approximate model”.
            </li>
            <li>
              Some dental landmarks (e.g. mandibular foramen, coronoid process, greater palatine foramen) were placed by
              computation from the model and are marked “Computed position” — they are approximate.
            </li>
            <li>Not yet included: the maxillary sinus and the fascial spaces themselves. Real third-molar scans are also missing — the ones shown are approximate copies.</li>
          </ul>
        </section>

        <section>
          <h3>Sources & licences</h3>
          <dl className="atlas-about-sources">
            <dt>3D models</dt>
            <dd>
              <A href="https://github.com/Z-Anatomy/Models-of-human-anatomy">Z-Anatomy</A> by Gauthier Kervyn and Marcin
              Zielinski — <A href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</A>.
            </dd>
            <dt>Original data</dt>
            <dd>
              <A href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/">BodyParts3D</A> © The Database Center for Life
              Science (DBCLS) — <A href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</A>.
            </dd>
            <dt>Descriptions</dt>
            <dd>
              Definitions shipped with Z-Anatomy, based on{' '}
              <A href="https://en.wikipedia.org/">Wikipedia</A> articles —{' '}
              <A href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</A>. Shortened and reformatted.
            </dd>
            <dt>“For dentists” notes</dt>
            <dd>
              Written for this atlas from standard dental anatomy. The choice of content follows the Anatomical Society’s{' '}
              <A href="https://pmc.ncbi.nlm.nih.gov/articles/PMC7083558/">
                Core Anatomy Syllabus for Dental Undergraduates
              </A>{' '}
              (Matthan et al., J Anat 2020).
            </dd>
            <dt>Software</dt>
            <dd>
              Odont is open source: <A href="https://github.com/serboba/dental-anatomy-atlas">source code on GitHub</A> (MIT
              licence). Built with React and three.js (MIT licence); font Inter (SIL Open Font Licence). The dental
              instruments were modelled for Odont in Blender.
            </dd>
            <dt>Voice</dt>
            <dd>
              The steps are read by a computer voice (<A href="https://github.com/hexgrad/kokoro">Kokoro-82M</A>, Apache 2.0). It
              reads our own texts; the recordings are stored on this site.
            </dd>
          </dl>
          <p className="atlas-about-small">
            Because the source models are share-alike, the 3D model and texts in this atlas are shared under{' '}
            <A href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</A> too: you may reuse them, also
            commercially, if you credit the sources above and share your version under the same licence.
          </p>
        </section>

        <section>
          <h3>Privacy</h3>
          <p>
            No accounts, cookies, analytics or tracking. Everything runs in your browser; your choices are not sent
            anywhere. The hosting provider may keep standard technical server logs.
          </p>
        </section>

        <section>
          <h3>Made by</h3>
          <p>
            <A href="https://www.linkedin.com/in/servet-bora-bayraktar">Servet Bora Bayraktar</A> (LinkedIn)
          </p>
        </section>

        {SITE.contact && (
          <section>
            <h3>Found a mistake?</h3>
            <p>
              Corrections are very welcome:{' '}
              {SITE.contact.includes('@') ? <a href={`mailto:${SITE.contact}`}>{SITE.contact}</a> : <A href={SITE.contact}>{SITE.contact}</A>}
            </p>
          </section>
        )}

        <div className="atlas-about-foot">
          <button className="atlas-btn-primary" onClick={onClose}>
            Got it
          </button>
        </div>
      </div>
    </dialog>
  );
}

export const NOTICE_KEY = 'atlas-notice-dismissed-v1';
export const TOUR_KEY = 'odont-tour-seen-v1';

export function storageGet(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function storageSet(key: string, value = '1') {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode: ignore */
  }
}

/** One-time notice for first visits. Storage may be unavailable (private mode): then it just shows again. */
export function FirstVisitNotice({ onAbout }: { onAbout: () => void }) {
  const { state } = useAtlas();
  // React owns the element: hide it through state (removing the DOM node by hand crashed React).
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(NOTICE_KEY) === '1';
    } catch {
      return false; // storage blocked
    }
  });
  // the notice has done its job once the visitor starts using the atlas (selects something or opens a guide)
  useEffect(() => {
    if (!dismissed && (state.selected || state.guide)) close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.selected, state.guide]);
  if (dismissed) return null;
  function close() {
    try {
      localStorage.setItem(NOTICE_KEY, '1');
    } catch {
      /* ignore */
    }
    setDismissed(true);
  }
  return (
    <div className="atlas-notice" role="note">
      <p>
        <strong>Free study tool</strong> · not medical advice
      </p>
      <button
        className="atlas-notice-link"
        onClick={() => {
          close();
          onAbout();
        }}
      >
        Sources
      </button>
      <button className="atlas-icon-btn" onClick={close} aria-label="Dismiss notice">
        <IconClose />
      </button>
    </div>
  );
}
