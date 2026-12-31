"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import {
  ArrowBigUp,
  ArrowRight,
  CircleAlert,
  CircleCheck,
  Clock,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Lock,
  Mail,
  Server,
  Shield,
  TriangleAlert,
  User,
  WifiOff,
} from "lucide-react";

import { BrandMark, BrandName } from "@/components/ward-management/brand-mark";
import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";
import { DEMO_PASS_HOURS } from "@/lib/front-door-pass";

import styles from "./front-door.module.css";

/** The BedChart mark (D-261) in the front door's frosted glass tile, in the hero band's colours. */
export function DoorMark() {
  return (
    <span className={styles.mark}>
      <BrandMark size={40} />
    </span>
  );
}

const BOARD_PATTERN = "oorohooocoorooohroooc";
const CAP_CLASS: Record<string, string | undefined> = {
  r: styles.capReady,
  h: styles.capHeld,
  c: styles.capClosed,
};

/** The faint bed board behind the band: decoration only, the same on every load. */
export function BedBoardTexture({ rows = 18 }: { rows?: number }) {
  return (
    <div className={styles.bgboard} aria-hidden="true">
      {Array.from({ length: 12 }, (_, column) => (
        <div className={styles.bcol} key={column}>
          <span className={styles.bhead} />
          {Array.from({ length: rows }, (_, row) => {
            const kind = BOARD_PATTERN.charAt((column * 5 + row * 3) % BOARD_PATTERN.length);
            return <span key={row} className={`${styles.cap} ${CAP_CLASS[kind] ?? ""}`} />;
          })}
        </div>
      ))}
    </div>
  );
}

const IDLE_MINUTES = CLINICAL_VALUES.idleLock.value;
const SESSION_HOURS = CLINICAL_VALUES.sessionLimit.value;

/**
 * A15-04 (Josh, 13 Nov 2026): the first two points differ by door. The account door limits a person
 * to their role and asks for a fresh sign-in every SESSION_HOURS. On the demo-code door anyone can
 * pick any desk, the idle lock is a privacy cover and the code lasts DEMO_PASS_HOURS. The values are
 * read from their constants; only where they are shown changes.
 */
export function doorPoints(demo: boolean) {
  return demo
    ? {
        role: { pill: "Any desk's view", title: "Pick any desk", body: "See what each role sees." },
        lock: {
          pill: `Covers after ${IDLE_MINUTES} minutes`,
          title: "Covers when left",
          body: `Covers the screen after ${IDLE_MINUTES} minutes without use. A code lasts ${DEMO_PASS_HOURS} hours.`,
        },
      }
    : {
        role: {
          pill: "Your role, your view",
          title: "Your role, your view",
          body: "You see and change only what your role needs.",
        },
        lock: {
          pill: `Locks after ${IDLE_MINUTES} minutes`,
          title: "Locks when left",
          body: `After ${IDLE_MINUTES} minutes without use, and a fresh sign-in every ${SESSION_HOURS} hours.`,
        },
      };
}

/** D-772: a ward TV has no role of a person's and does not lock, so its set-up page says neither. */
const TV_DOOR_POINTS: ReturnType<typeof doorPoints> = {
  role: { pill: "One ward, read only", title: "One ward, read only", body: "Nothing can be changed from the TV." },
  lock: {
    pill: "Stays on",
    title: "Stays on",
    body: "It does not lock when left. Its access can be ended at any time.",
  },
};

function Brand({ points }: { points: ReturnType<typeof doorPoints> }) {
  return (
    <section className={styles.brand} aria-label="About BedChart">
      <div className={styles.brandTop}>
        <DoorMark />
        <BrandName name="BedChart" className={styles.wordmark} />
        <span className={styles.syn}>
          <i aria-hidden="true" />
          Synthetic data
        </span>
      </div>
      <div className={styles.brandCopy}>
        <p className={styles.eyebrow}>WA mental health bed flow</p>
        <p className={styles.brandTitle}>Beds, referrals and moves across the network, in one shared view.</p>
      </div>
      <ul className={styles.pills}>
        <li>
          <Shield aria-hidden="true" />
          {points.role.pill}
        </li>
        <li>
          <Lock aria-hidden="true" />
          {points.lock.pill}
        </li>
      </ul>
      <ul className={styles.assure}>
        <li>
          <span className={styles.ai}>
            <Shield aria-hidden="true" />
          </span>
          <span>
            <b>{points.role.title}</b>
            {points.role.body}
          </span>
        </li>
        <li>
          <span className={styles.ai}>
            <Lock aria-hidden="true" />
          </span>
          <span>
            <b>{points.lock.title}</b>
            {points.lock.body}
          </span>
        </li>
      </ul>
    </section>
  );
}

/**
 * The Night entrance: navy screen, bed texture, brand band and a panel holding one card. `note`
 * says a message sits on the card, so short phones make room for it.
 */
/**
 * An iPhone works out how far to pan the page for the keyboard from where the field sat before the
 * band folded away (front-door.module.css). The fold then lifts the field, so the pan overshoots and
 * leaves the field cut off above a blank sheet. Once the keyboard is up, bring the page back to the
 * top, but only when the field still clears the keyboard from there.
 */
function useKeyboardSettle(screen: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const node = screen.current;
    const viewport = window.visualViewport;
    if (!node || !viewport) return;
    let frame = 0;
    let later = 0;
    const settle = () => {
      frame = 0;
      const field = document.activeElement;
      if (!(field instanceof HTMLInputElement) || !node.contains(field) || viewport.scale > 1) return;
      const panned = node.scrollTop > 0 || viewport.offsetTop > 0 || window.scrollY > 0;
      const fits = field.getBoundingClientRect().bottom + node.scrollTop + 16 <= viewport.height;
      if (!panned || !fits) return;
      node.scrollTop = 0;
      window.scrollTo(0, 0);
    };
    const soon = () => {
      if (!frame) frame = window.requestAnimationFrame(settle);
    };
    const opened = () => {
      soon();
      window.clearTimeout(later);
      later = window.setTimeout(soon, 350);
    };
    node.addEventListener("focusin", opened);
    viewport.addEventListener("resize", soon);
    viewport.addEventListener("scroll", soon);
    return () => {
      node.removeEventListener("focusin", opened);
      viewport.removeEventListener("resize", soon);
      viewport.removeEventListener("scroll", soon);
      window.cancelAnimationFrame(frame);
      window.clearTimeout(later);
    };
  }, [screen]);
}

export function DoorScreen({
  label,
  note,
  demo = false,
  tv = false,
  children,
}: {
  label: string;
  note: boolean;
  /** The demo-code door: its first two points describe the demo, not the signed-in site (A15-04). */
  demo?: boolean;
  /** The ward TV's set-up page (D-772). */
  tv?: boolean;
  children: ReactNode;
}) {
  const points = tv ? TV_DOOR_POINTS : doorPoints(demo);
  const panel = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  useKeyboardSettle(screen);
  // While someone types on a phone the band folds away (front-door.module.css). A tap on a button
  // would take the field's focus first, unfold the band and move the button from under the finger,
  // so the tap is lost. Keep the field's focus through the tap; the click still lands.
  useEffect(() => {
    const node = panel.current;
    if (!node) return;
    const keepTyping = (event: MouseEvent) => {
      const typing = document.activeElement instanceof HTMLInputElement && node.contains(document.activeElement);
      if (typing && event.target instanceof Element && event.target.closest("button")) event.preventDefault();
    };
    node.addEventListener("mousedown", keepTyping);
    return () => node.removeEventListener("mousedown", keepTyping);
  }, []);
  return (
    <div ref={screen} className={styles.screen}>
      <main id="main-content" className={`${styles.door} ${note ? styles.doorNote : ""}`} aria-label={label}>
        <BedBoardTexture />
        <Brand points={points} />
        <div ref={panel} className={styles.panel}>
          {children}
          <ul className={styles.facts}>
            <li>
              <Shield aria-hidden="true" />
              {points.role.pill}
            </li>
            <li>
              <Lock aria-hidden="true" />
              {points.lock.pill}
            </li>
          </ul>
          <p className={styles.safety}>
            <TriangleAlert aria-hidden="true" />
            <span>Synthetic data. Never enter real patient details.</span>
          </p>
        </div>
      </main>
    </div>
  );
}

export type DoorBannerTone = "danger" | "info" | "success" | "warning";
export type DoorBannerIcon = "alert" | "info" | "check" | "lock" | "clock" | "wifi" | "server" | "warning";

const BANNER_TONE: Record<DoorBannerTone, string> = {
  danger: styles.bannerDanger,
  info: styles.bannerInfo,
  success: styles.bannerSuccess,
  warning: styles.bannerWarning,
};

function BannerIcon({ icon }: { icon: DoorBannerIcon }) {
  switch (icon) {
    case "alert":
      return <CircleAlert aria-hidden="true" />;
    case "check":
      return <CircleCheck aria-hidden="true" />;
    case "lock":
      return <Lock aria-hidden="true" />;
    case "clock":
      return <Clock aria-hidden="true" />;
    case "wifi":
      return <WifiOff aria-hidden="true" />;
    case "server":
      return <Server aria-hidden="true" />;
    case "warning":
      return <TriangleAlert aria-hidden="true" />;
    default:
      return <Info aria-hidden="true" />;
  }
}

/** One message on the card. A refusal is an alert; everything else is a status. */
export function DoorBanner({
  tone,
  icon,
  title,
  body,
  children,
  id,
}: {
  tone: DoorBannerTone;
  icon: DoorBannerIcon;
  title: string;
  body?: string | null;
  children?: ReactNode;
  /** Lets a field name this message with `aria-describedby`. */
  id?: string;
}) {
  return (
    <div id={id} className={`${styles.banner} ${BANNER_TONE[tone]}`} role={tone === "danger" ? "alert" : "status"}>
      <BannerIcon icon={icon} />
      <p>
        <b>{title}</b>
        {body}
        {children}
      </p>
    </div>
  );
}

/**
 * An empty box says what to type under itself, in place of the browser's own bubble. The form still does
 * not send, and focus still goes to the first box that needs attention.
 */
export function useEmptyBox(label: string) {
  const id = useId();
  const [empty, setEmpty] = useState(false);
  return {
    id,
    empty,
    clear: () => setEmpty(false),
    onInvalid: (event: FormEvent<HTMLInputElement>) => {
      const box = event.currentTarget;
      if (!box.validity.valueMissing) return;
      event.preventDefault();
      setEmpty(true);
      if (box.form?.querySelector("input:invalid") === box) box.focus();
    },
    message: empty ? (
      <p id={id} className={`${styles.hint} ${styles.hintDanger}`} role="status">
        <CircleAlert aria-hidden="true" />
        <span>Type your {label.charAt(0).toLowerCase() + label.slice(1)}</span>
      </p>
    ) : null,
  };
}

export function EmailField({
  id,
  value,
  onChange,
  disabled,
  invalid,
  inputRef,
  label = "Email",
  icon = "mail",
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
  label?: string;
  /** The Ward Flow sign-in page calls the account's email its username, with a person icon. */
  icon?: "mail" | "user";
}) {
  const box = useEmptyBox(label);
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.inwrap}>
        <span className={styles.lead}>
          {icon === "user" ? <User aria-hidden="true" /> : <Mail aria-hidden="true" />}
        </span>
        <input
          ref={inputRef}
          className={styles.input}
          id={id}
          type="email"
          autoComplete="username"
          autoCapitalize="off"
          inputMode="email"
          spellCheck={false}
          placeholder="name@example.invalid"
          value={value}
          onChange={(event) => {
            box.clear();
            onChange(event.target.value);
          }}
          onInvalid={box.onInvalid}
          required
          disabled={disabled}
          aria-invalid={invalid || box.empty || undefined}
          aria-describedby={box.empty ? box.id : undefined}
        />
      </div>
      {box.message}
    </div>
  );
}

/** A password field with Show and Caps Lock warning. `after` replaces the Caps Lock line's place. */
export function PasswordField({
  id,
  label = "Password",
  value,
  onChange,
  autoComplete = "current-password",
  icon = "lock",
  disabled,
  invalid,
  minLength,
  describedBy,
  action,
  after,
  inputRef,
}: {
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: "current-password" | "new-password";
  icon?: "lock" | "key";
  disabled?: boolean;
  invalid?: boolean;
  minLength?: number;
  describedBy?: string;
  action?: ReactNode;
  after?: ReactNode;
  inputRef?: RefObject<HTMLInputElement | null>;
}) {
  const [shown, setShown] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const box = useEmptyBox(label);
  const readCaps = (event: KeyboardEvent<HTMLInputElement>) =>
    setCapsLock(event.getModifierState?.("CapsLock") === true);
  return (
    <div className={styles.field}>
      <div className={styles.labelRow}>
        <label htmlFor={id}>{label}</label>
        {action}
      </div>
      <div className={styles.inwrap}>
        <span className={styles.lead}>
          {icon === "key" ? <KeyRound aria-hidden="true" /> : <Lock aria-hidden="true" />}
        </span>
        <input
          ref={inputRef}
          className={`${styles.input} ${styles.pwi}`}
          id={id}
          type={shown ? "text" : "password"}
          autoComplete={autoComplete}
          autoCapitalize="off"
          spellCheck={false}
          value={value}
          onChange={(event) => {
            box.clear();
            onChange(event.target.value);
          }}
          onInvalid={box.onInvalid}
          onKeyDown={readCaps}
          onKeyUp={readCaps}
          onBlur={() => setCapsLock(false)}
          required
          minLength={minLength}
          disabled={disabled}
          aria-invalid={invalid || box.empty || undefined}
          aria-describedby={[describedBy, box.empty ? box.id : null].filter(Boolean).join(" ") || undefined}
        />
        <button
          type="button"
          className={styles.reveal}
          aria-label={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={shown}
          aria-controls={id}
          disabled={disabled}
          onClick={() => setShown((value) => !value)}
        >
          {shown ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </button>
      </div>
      {box.message}
      {capsLock && (
        <p className={`${styles.hint} ${styles.hintWarn}`} role="status">
          <ArrowBigUp aria-hidden="true" />
          <span>Caps Lock is on.</span>
        </p>
      )}
      {after}
    </div>
  );
}

/** The primary button's arrow, which slides a little on hover. */
export function Arrow() {
  return (
    <span className={styles.arr}>
      <ArrowRight aria-hidden="true" />
    </span>
  );
}

export function Spinner({ dim }: { dim?: boolean }) {
  return <span className={`${styles.spin} ${dim ? styles.spinDim : ""}`} aria-hidden="true" />;
}

export function SessionNote({ children }: { children: ReactNode }) {
  return (
    <p className={styles.sessionNote}>
      <Clock aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

export { IDLE_MINUTES, SESSION_HOURS };
