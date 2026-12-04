"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import gsap from "gsap";
import { ArrowLeft, ArrowUpLeft, BookOpen, Home, Info, Menu, Play, Search, ShoppingBag, UserRound, X } from "lucide-react";
import { useAmbientSound } from "@/components/maison/MaisonAmbientSound";
import MaisonSoundBars from "@/components/maison/MaisonSoundBars";
import { lockDocumentScroll } from "@/lib/document-scroll-lock";
import { useCartCount } from "@/context/CartCountContext";
import { useGuestCart } from "@/lib/fertini-guest-cart";
import { useProductSearch } from "@/components/hooks/useProductSearch";
import { classifyMenuDrag, FERTINI_TOUCH_MENU, menuProgress, settleMenuDrag } from "@/lib/fertini-menu-gesture";

const menuLinks = [
  { href: "/", label: "صفحه اصلی", sub: "FERTINI / HOME", icon: Home },
  { href: "/products", label: "مجموعه عطرها", sub: "THE COLLECTION", icon: ShoppingBag },
  { href: "/journal", label: "ژورنال رایحه", sub: "THE JOURNAL", icon: BookOpen },
  { href: "/about", label: "درباره ما", sub: "OUR STORY", icon: Info },
] as const;

function SoundToggle({playing,toggle,className}:{
 playing:boolean;toggle:()=>void;className:string;
}){
 return <button type="button"
   className={"maison-icon-button fertini-header-sound "+className+(playing?" is-playing":"")}
   onClick={toggle} aria-label={playing?"قطع موسیقی":"پخش موسیقی محیط"}
   aria-pressed={playing} title={playing?"توقف موسیقی":"پخش موسیقی"}>
   <span className="fertini-sound-toggle__play" aria-hidden="true"><Play size={19} strokeWidth={1.4}/></span>
   <span className="fertini-sound-toggle__bars" aria-hidden="true"><MaisonSoundBars/></span>
 </button>;
}
export default function LuxuryNavbar() {
  const pathname = usePathname();
  const { cartCount } = useCartCount();
  const { count: guestCartCount } = useGuestCart();
  const displayedCartCount = cartCount + guestCartCount;
  const { enabled: soundEnabled, playing: soundPlaying, toggle: toggleSound } = useAmbientSound();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuMounted, setMenuMounted] = useState(false);
  const [menuDrag, setMenuDrag] = useState<number | null>(null);
  const menuOpenFrame = useRef(0);
  const menuGesture = useRef<{ id: number; x: number; y: number; start: number; open: boolean; dragging: boolean } | null>(null);
  const suppressMenuClick = useRef(0);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const menuCloseRef = useRef<HTMLButtonElement>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchMounted, setSearchMounted] = useState(false);
  const [query, setQuery] = useState("");
  const [scrolled, setScrolled] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const menuPanelRef = useRef<HTMLDivElement>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const { products, loading, error, hasSearched } = useProductSearch(query, {
    enabled: searchOpen, limit: 8, debounceMs: 250,
  });

  const dismiss = useCallback(() => {
    window.cancelAnimationFrame(menuOpenFrame.current);
    menuOpenFrame.current = 0;
    menuGesture.current = null;
    setMenuDrag(null);
    setMenuOpen(false);
    setSearchOpen(false);
    setQuery("");
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const id = window.requestAnimationFrame(dismiss);
    return () => window.cancelAnimationFrame(id);
  }, [pathname, dismiss]);

  const overlayOpen = menuMounted || searchMounted;
  useEffect(() => {
    if (!overlayOpen) return;
    const releaseScroll = lockDocumentScroll();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        dismiss();
        lastTriggerRef.current?.focus();
      }
      if (event.key === "Tab") {
        const panel = document.querySelector<HTMLElement>(".maison-active-overlay:not([inert])");
        if (!panel) return;
        const focusable = [...panel.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled])')].filter(el => el.tabIndex >= 0 && el.offsetParent !== null);
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => { releaseScroll(); document.removeEventListener("keydown", onKeyDown); };
  }, [overlayOpen, dismiss]);

  useEffect(() => {
    if (searchOpen) {
      const id = window.requestAnimationFrame(() => searchRef.current?.focus());
      return () => window.cancelAnimationFrame(id);
    }
  }, [searchOpen]);

  useEffect(() => {
    if (!menuOpen || !menuPanelRef.current || window.matchMedia(FERTINI_TOUCH_MENU).matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const context = gsap.context(() => {
      gsap.fromTo(".maison-menu-entry", { y: 27, opacity: 0 },
        { y: 0, opacity: 1, duration: .73, stagger: .075, ease: "power3.out", clearProps: "transform,opacity" });
    }, menuPanelRef);
    return () => context.revert();
  }, [menuOpen]);

  useEffect(() => () => window.cancelAnimationFrame(menuOpenFrame.current), []);

  function openMenu(event: React.MouseEvent<HTMLButtonElement>) {
    lastTriggerRef.current = event.currentTarget;
    setSearchOpen(false);
    setQuery("");
    setMenuMounted(true);
    if (!window.matchMedia(FERTINI_TOUCH_MENU).matches || menuMounted) {
      setMenuOpen(true);
      return;
    }
    // Paint the mounted, closed styles first. A single CSS transition then
    // handles entering, reversing during entry, and the complete exit.
    window.cancelAnimationFrame(menuOpenFrame.current);
    menuOpenFrame.current = window.requestAnimationFrame(() => {
      menuOpenFrame.current = window.requestAnimationFrame(() => {
        menuOpenFrame.current = 0;
        setMenuOpen(true);
      });
    });
  }
  useEffect(() => {
    if (!menuOpen || !window.matchMedia(FERTINI_TOUCH_MENU).matches) return;
    const frame = window.requestAnimationFrame(() => menuCloseRef.current?.focus({ preventScroll: true }));
    return () => window.cancelAnimationFrame(frame);
  }, [menuOpen]);

  function beginMenuGesture(event: PointerEvent<HTMLElement>, open: boolean) {
    if (event.pointerType !== "touch" || !event.isPrimary || searchMounted
      || (!open && menuMounted) || !window.matchMedia(FERTINI_TOUCH_MENU).matches) return;
    menuGesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY,
      start: event.timeStamp, open, dragging: false };
  }

  function moveMenuGesture(event: PointerEvent<HTMLElement>) {
    const gesture = menuGesture.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x;
    if (!gesture.dragging) {
      const intent = classifyMenuDrag(dx, event.clientY - gesture.y, gesture.open);
      if (intent === "ignore") menuGesture.current = null;
      if (intent !== "drag") return;
      gesture.dragging = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const width = menuPanelRef.current?.offsetWidth || Math.min(window.innerWidth, 472);
    setMenuDrag(menuProgress(dx, width, gesture.open));
  }

  function finishMenuGesture(event: PointerEvent<HTMLElement>, cancelled = false) {
    const gesture = menuGesture.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    menuGesture.current = null;
    if (!gesture.dragging) return;
    suppressMenuClick.current = performance.now() + 350;
    const width = menuPanelRef.current?.offsetWidth || Math.min(window.innerWidth, 472);
    const open = cancelled ? gesture.open : settleMenuDrag(event.clientX - gesture.x, width, event.timeStamp - gesture.start, gesture.open);
    if (!gesture.open && open) lastTriggerRef.current = menuTriggerRef.current;
    setMenuMounted(true);
    setMenuOpen(open);
    setMenuDrag(null);
    if (gesture.open && !open) lastTriggerRef.current?.focus({ preventScroll: true });
  }

  function closeMenu() {
    dismiss();
    lastTriggerRef.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (!menuMounted || menuOpen) return;
    const timeout=window.setTimeout(()=>setMenuMounted(false),580);
    return ()=>window.clearTimeout(timeout);
  },[menuMounted,menuOpen]);
  // Keep the search panel and its backdrop in the DOM for their exit motion.
  useEffect(() => {
    if (!searchMounted || searchOpen) return;
    const timeout=window.setTimeout(()=>setSearchMounted(false),520);
    return ()=>window.clearTimeout(timeout);
  },[searchMounted,searchOpen]);
  function openSearch(event: React.MouseEvent<HTMLButtonElement>) {
    window.cancelAnimationFrame(menuOpenFrame.current);
    menuOpenFrame.current = 0;
    lastTriggerRef.current = event.currentTarget;
    setMenuOpen(false);
    setMenuMounted(false);
    setSearchMounted(true);
    setSearchOpen(true);
  }

  return (
    <>
      <header className={"maison-header " + (scrolled ? "maison-header--scrolled" : "")} dir="rtl">
        <div className="maison-header__inner">
          <div className="maison-header__right">
            <button type="button" className="maison-icon-button maison-menu-trigger" ref={menuTriggerRef} onClick={openMenu} aria-label="باز کردن منو" aria-expanded={menuOpen} aria-controls="maison-menu">
              <Menu size={21} strokeWidth={1.3} />
            </button>
            {soundEnabled && <SoundToggle playing={soundPlaying} toggle={toggleSound} className="fertini-header-sound--mobile"/>}
            <nav className="maison-header__navigation" aria-label="ناوبری اصلی">
              <Link href="/" aria-current={pathname === "/" ? "page" : undefined}>خانه</Link>
              <Link href="/products" aria-current={pathname === "/products" ? "page" : undefined}>عطرها</Link>
              <Link href="/journal" aria-current={pathname?.startsWith("/journal") ? "page" : undefined}>ژورنال</Link>
            </nav>
          </div>
          <Link href="/" className="maison-header__brand" aria-label="FERTINI — صفحه اصلی" dir="ltr">
            <strong>FERTINI</strong><span>THE FRAGRANCE HOUSE</span>
          </Link>
          <div className="maison-header__left">
            {soundEnabled && <SoundToggle playing={soundPlaying} toggle={toggleSound} className="fertini-header-sound--desktop"/>}
            <button type="button" className="maison-icon-button" aria-label="جستجوی عطرها" aria-expanded={searchOpen} onClick={openSearch}><Search size={20} strokeWidth={1.3} /></button>
            <Link href="/account" className="maison-icon-button maison-header__account" aria-label="حساب کاربری"><UserRound size={20} strokeWidth={1.3} /></Link>
            <Link href="/cart" className="maison-icon-button maison-header__cart" aria-label={"سبد خرید، " + displayedCartCount + " محصول"}>
              <ShoppingBag size={20} strokeWidth={1.3} />
              {displayedCartCount > 0 && <span className="maison-header__count" aria-hidden="true">{displayedCartCount > 99 ? "+99" : displayedCartCount}</span>}
            </Link>
          </div>
        </div>
      </header>

      {!menuOpen && !searchMounted && <div className="fertini-menu-edge" aria-hidden="true"
        onPointerDown={event => beginMenuGesture(event, false)} onPointerMove={moveMenuGesture}
        onPointerUp={finishMenuGesture} onPointerCancel={event => finishMenuGesture(event, true)}
        onLostPointerCapture={event => { if (event.target === event.currentTarget) finishMenuGesture(event, true); }} />}
      {(menuMounted || menuDrag !== null) && (
        <div id="maison-menu"
          className={"maison-overlay maison-active-overlay maison-overlay--menu"+(menuOpen?" is-open":" is-closing")+(menuDrag !== null?" is-dragging":"")}
          style={menuDrag !== null ? { "--fertini-menu-progress": menuDrag } as CSSProperties : undefined}
          role="dialog" aria-modal={menuOpen} aria-hidden={!menuOpen} inert={!menuOpen} aria-label="منوی فروشگاه">
          <button type="button" className="maison-overlay__backdrop" tabIndex={-1} aria-label="بستن منو" onClick={closeMenu}/>
          <div className="maison-menu" ref={menuPanelRef}
            onPointerDown={event => beginMenuGesture(event, true)} onPointerMove={moveMenuGesture}
            onPointerUp={finishMenuGesture} onPointerCancel={event => finishMenuGesture(event, true)}
            onLostPointerCapture={event => { if (event.target === event.currentTarget) finishMenuGesture(event, true); }}
            onClickCapture={event => {
              if (event.detail > 0 && performance.now() < suppressMenuClick.current) {
                event.preventDefault();
                event.stopPropagation();
              }
            }}>
            <div className="maison-menu__head">
              <span className="maison-overline" lang="en" dir="ltr">FERTINI / INDEX</span>
              <button type="button" className="maison-icon-button" ref={menuCloseRef} onClick={closeMenu} aria-label="بستن منو"><X size={23} strokeWidth={1.2}/></button>
            </div>
            <nav aria-label="فهرست کامل سایت" className="maison-menu__links">
              {menuLinks.map((item, index) => (
                <Link key={item.href} href={item.href} onClick={dismiss} className="maison-menu-entry" aria-current={pathname === item.href ? "page" : undefined}>
                  <span className="maison-menu__number" lang="en">{String(index+1).padStart(2,"0")}</span>
                  <item.icon className="fertini-menu-entry-icon" size={23} strokeWidth={1.55} aria-hidden="true"/>
                  <span className="maison-menu__text">{item.label}<small lang="en" dir="ltr">{item.sub}</small></span>
                </Link>
              ))}
            </nav>
            <button type="button" className="fertini-menu-bottom-dismiss" tabIndex={-1} aria-label="بستن منو" onClick={closeMenu}/>
            <p className="maison-menu__foot" lang="en" dir="ltr">A QUIET STUDY OF SCENT — FERTINI 2026</p>
          </div>
        </div>
      )}

      {searchMounted && (
        <div className={"maison-overlay maison-active-overlay maison-overlay--search"+(searchOpen?" is-open":" is-closing")} role="dialog" aria-modal={searchOpen} aria-hidden={!searchOpen} inert={!searchOpen} aria-label="جستجوی عطرها">
          <button type="button" className="maison-overlay__backdrop" onClick={dismiss} aria-label="بستن جستجو" tabIndex={-1} />
          <section className="maison-search" dir="rtl">
            <div className="maison-search__head">
              <span className="maison-overline" lang="en" dir="ltr">THE FRAGRANCE INDEX</span>
              <button type="button" className="maison-icon-button" onClick={dismiss} aria-label="بستن جستجو"><X size={23} strokeWidth={1.3}/></button>
            </div>
            <div className="maison-search__field">
              <Search size={21} strokeWidth={1.3} aria-hidden="true"/>
              <input ref={searchRef} value={query} onChange={event => setQuery(event.target.value)}
                placeholder="چه رایحه‌ای در ذهن دارید؟" type="search" inputMode="search" autoComplete="off"
                aria-label="جستجو در مجموعه عطرها" aria-controls="maison-search-results" />
              {query && <button type="button" onClick={() => { setQuery(""); searchRef.current?.focus(); }} aria-label="پاک کردن جستجو"><X size={17}/></button>}
            </div>
            <div id="maison-search-results" className="maison-search__results" aria-live="polite">
              {!query.trim() && <p>نام عطر یا برند موردنظرتان را بنویسید.</p>}
              {loading && query.trim() && <p>در حال جستجو در مجموعه…</p>}
              {!loading && error && <p role="alert">جستجو در دسترس نیست. دوباره تلاش کنید.</p>}
              {!loading && !error && hasSearched && products.length === 0 && <p>رایحه‌ای با این نام پیدا نشد.</p>}
              {!loading && !error && products.map((product, index) => (
                <Link key={product.id} href={product.href || "/products/" + product.id} onClick={dismiss} className="maison-search__result">
                  <span lang="en" dir="ltr" className="maison-search__result-index">{String(index+1).padStart(2,"0")}</span>
                  <span className="maison-search__result-name">{product.name}<small>{product.demo?"نمونه نمایشی · ":null}{product.volumesMl?.length ? product.volumesMl.join(" / ") + " ml" : "FERTINI COLLECTION"}</small></span>
                  <ArrowLeft size={17} strokeWidth={1.2}/>
                </Link>
              ))}
            </div>
            <Link href="/products" onClick={dismiss} className="maison-search__all">مشاهده تمام عطرها <ArrowUpLeft size={17} strokeWidth={1.2}/></Link>
          </section>
        </div>
      )}
    </>
  );
}
