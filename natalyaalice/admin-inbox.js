/* admin-inbox.js — Admin in der App (nur Joscha / Ben)
 *
 *   GoAdmin.open(host, tab)   → Vollbild mit Burger-Menü: Nachrichten, Erinnerungen, Nutzer (Infobox per Profilbild,
 *                               Ziele, Rolle, Pausieren, Löschen), Editor (/workout/kurse/), Social Media Links, Circles
 *   GoAdmin.unread(host)      → Promise<Anzahl neuer Nachrichten seit dem letzten Öffnen>
 *
 * host: rest(path, opts), sessionAccount, toast(msg)
 * Daten über RPCs aus go-admin.sql (security definer, prüfen go_is_admin()).
 * Optik: Coach-Portal-Klassen (.cp-*) aus index.html.
 */
(function (global) {
  "use strict";

  var host = null;
  var PEN = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  var st = null;

  var TYPE_TITLE = {
    ernaehrung: "Ernährung",
    stempelkarte: "Stempelkarte",
    web_call: "Initialgespräch",
    routine: "12-Wochen-Routine",
    zirkel: "Friday Fitness Circle",
    kraft_tracking: "Kraft-Tracking",
    personal_training: "Personal Training",
    merch: "Merch"
  };

  var CSS =
    ".ga-h3{margin:18px 0 4px;font:700 13px/1.3 Inter,system-ui,sans-serif;letter-spacing:.04em;text-transform:uppercase;color:rgba(42,33,24,.6)}" +
    ".ga-item{display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid rgba(42,33,24,.1)}" +
    ".ga-face{width:42px;height:42px;flex:none;border-radius:50%;object-fit:cover;background:#E6DED0;display:grid;place-items:center;font-weight:700}" +
    ".ga-copy{flex:1;min-width:0}" +
    ".ga-copy b{font-weight:700}" +
    ".ga-copy p{margin:0;font-size:15px;line-height:1.35}" +
    ".ga-when{display:block;font-size:12px;color:rgba(42,33,24,.6)}" +
    ".ga-item.is-new .ga-copy p::before{content:'';display:inline-block;width:8px;height:8px;margin:0 6px 1px 0;border-radius:50%;background:#111}" +
    ".ga-act{flex:none;min-height:36px;padding:0 14px;border-radius:999px;border:1.5px solid #111;background:transparent;color:#111;font:inherit;font-size:13px;font-weight:700;cursor:pointer}" +
    ".ga-act.is-on{background:#111;color:#fff}" +
    ".ga-act.is-blue{background:#1D9BF0;border-color:#1D9BF0;color:#fff}" +
    ".ga-nick{font-weight:500;color:rgba(42,33,24,.6)}" +
    ".ga-vc{display:inline-grid;place-items:center;width:14px;height:14px;margin-left:3px;vertical-align:super;border-radius:50%;background:#1D9BF0;line-height:0;font-size:0}" +
    ".ga-vc svg{display:block;width:100%;height:100%}" +
    /* Nutzer- und Circle-Zeilen */
    ".ga-rows{display:flex;flex-direction:column;gap:2px;font-size:13px;line-height:1.35;color:rgba(42,33,24,.75)}" +
    ".ga-rows .ga-r1{font-size:15px;color:#2A2118}" +
    ".ga-rows span.ga-sep::before{content:' · '}" +
    ".ga-link{background:none;border:0;padding:0;font:inherit;color:inherit;text-decoration:underline;cursor:pointer;text-align:left}" +
    ".ga-pill{flex:none;align-self:center;min-height:34px;padding:0 14px;border-radius:999px;border:1.5px solid #111;background:transparent;color:#111;font:inherit;font-size:13px;font-weight:700;cursor:pointer;white-space:nowrap}" +
    ".ga-pill.is-fill{background:#111;color:#fff}" +
    ".ga-pill.is-blue{background:#1D9BF0;border-color:#1D9BF0;color:#fff}" +
    ".ga-rolestack{display:inline-flex;flex-direction:column;gap:4px;align-items:stretch}" +
    ".ga-pill.is-admin{background:#C7413B;border-color:#C7413B;color:#fff}" +
    ".ga-pill.is-owner{background:#E4469A;border-color:#E4469A;color:#fff}" +
    "@media (max-width:600px){.ga-item:has(.ga-wa){flex-wrap:wrap}.ga-item:has(.ga-wa) .ga-copy{flex:1 1 calc(100% - 54px)}.ga-item .ga-wa{margin-left:54px}}" +
    ".ga-nf{display:block;margin:0 0 12px}" +
    ".ga-nf span{display:block;font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:rgba(42,33,24,.6);margin-bottom:6px}" +
    ".ga-nf input,.ga-nf select,.ga-nf__pick{display:block;width:100%;box-sizing:border-box;min-height:46px;padding:0 16px;border-radius:999px;border:1.5px solid rgba(42,33,24,.3);background:transparent;font:inherit;font-size:15px;color:#111;text-align:left;cursor:pointer}" +
    ".ga-newacc .ga-info__top{margin-bottom:14px}" +
    ".ga-newacc__btns{grid-template-columns:1fr 1fr}" +
    ".ga-qrcard{width:min(86vw,340px);aspect-ratio:5/8;box-sizing:border-box;background:#C7413B;color:#F6F1E8;border-radius:18px;padding:18px 14px 16px;display:flex;flex-direction:column;align-items:center;box-shadow:0 18px 40px rgba(0,0,0,.28)}" +
    "body .ga-qrcard .ga-qrcard__brand{font-family:'Playfair Display',Georgia,serif !important;font-weight:600 !important;font-size:26px !important;line-height:1.05;letter-spacing:-.02em;margin:2px 0 14px}" +
    ".ga-qrcard__band{width:calc(100% + 28px);margin:0 -14px;padding:18px 0;background:rgba(0,0,0,.22);display:grid;place-items:center}" +
    ".ga-qrcard__code{background:#fff;padding:10px;border-radius:10px;line-height:0}" +
    ".ga-qrcard__foot{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;width:100%}" +
    "body .ga-qrcard .ga-qrcard__name{font-family:'Playfair Display',Georgia,serif !important;font-weight:600 !important;font-size:22px !important;line-height:1.2;text-align:center}" +
    ".ga-qrcard__nick{font-size:15px;font-weight:600;opacity:.9;margin-top:4px;text-align:center}" +
    ".ga-qrcard__code-line{margin-top:14px;font-size:15px;font-weight:600;white-space:nowrap;text-align:center}" +
    ".ga-rec__next{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid rgba(42,33,24,.12);font-size:15px}" +
    ".ga-rec__next span:last-child{color:rgba(42,33,24,.65);text-align:right}" +
    /* Suchfelder in der Breite der Knöpfe (1/5, mind. 168 px), linksbündig */
    ".ga-search{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0}" +
    ".ga-search input{flex:0 0 auto;width:max(20%,168px);box-sizing:border-box}" +
    ".ga-search input{min-height:44px;padding:0 14px;border-radius:999px;border:1.5px solid rgba(42,33,24,.3);background:transparent;font:inherit;font-size:15px;color:#111;min-width:0}" +
    ".ga-search input:focus{outline:none;border-color:#111}" +
    /* Knöpfe 1/5 der vollen Breite (mobil breiter), Formular ohne Rahmen und Flächen */
    ".ga-btn5{width:max(20%,168px);min-height:44px;padding:0 14px;border-radius:999px;border:1.5px solid #111;background:transparent;color:#111;font:inherit;font-size:14px;font-weight:700;cursor:pointer}" +
    ".ga-btn5.is-dark{background:#111;color:#fff}" +
    ".ga-tk__top{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 10px}" +
    ".ga-tk__form{margin:4px 0 18px}" +
    ".ga-tk__row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}" +
    "@media (max-width:600px){.ga-tk__row{grid-template-columns:1fr;gap:4px}}" +
    ".ga-tk__l{display:block;font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:rgba(42,33,24,.6);margin:0 0 14px}" +
    ".ga-tk__l select,.ga-tk__l textarea{display:block;width:100%;box-sizing:border-box;margin-top:8px;min-height:48px;padding:10px 16px;border-radius:14px;border:1.5px solid rgba(42,33,24,.3);background:transparent;font:inherit;font-size:15px;font-weight:400;letter-spacing:0;text-transform:none;color:#111}" +
    ".ga-tk__l select{border-radius:999px}" +
    ".ga-tk__btns{display:flex;gap:8px;justify-content:flex-end}" +
    ".ga-tk{border-top:1px solid rgba(42,33,24,.12);padding:12px 0}" +
    ".ga-tk.is-done{opacity:.55}" +
    ".ga-tk__head{display:flex;gap:10px;align-items:center;font-size:14px}" +
    ".ga-tk__head span{flex:1;color:rgba(42,33,24,.65)}" +
    ".ga-tk__head select{min-height:32px;padding:0 8px;border-radius:999px;border:1.5px solid #111;background:transparent;font:inherit;font-size:13px;font-weight:600}" +
    ".ga-tk__path{margin:4px 0 2px;font-size:13px;font-weight:700}" +
    ".ga-tk__body{margin:0;white-space:pre-wrap;font-size:15px}" +
    ".ga-tk__acts{display:flex;gap:16px;justify-content:flex-end;margin-top:4px}" +
    /* Ticket-Zeile: Vorschau links, Text mittig, Pillen rechts */
    ".ga-tk.is-row{display:grid;grid-template-columns:61px minmax(0,1fr) auto;gap:14px;align-items:start}" +
    ".ga-tk.is-row>.ga-tk__shotwrap{align-self:start}" +
    ".ga-tk__shot{position:relative;width:61px;height:76px;padding:0;border:0;border-radius:10px;background:#E6DED0 center/cover no-repeat;cursor:pointer;color:rgba(42,33,24,.6);font:600 12px/1.2 Inter,sans-serif}" +
    ".ga-tk__shot.is-empty{background:transparent;border:1.5px dashed rgba(42,33,24,.35)}" +
    ".ga-tk__shot i{position:absolute;right:-6px;top:-6px;min-width:20px;height:20px;border-radius:999px;background:#111;color:#fff;font:700 11px/20px Inter,sans-serif;font-style:normal;text-align:center}" +
    ".ga-tk__main{min-width:0}" +
    ".ga-tk__meta{font-size:13px;color:rgba(42,33,24,.65)}.ga-tk__meta b{color:#111;margin-right:6px}" +
    ".ga-tk__note{display:block;width:100%;box-sizing:border-box;margin-top:8px;min-height:40px;padding:8px 12px;border-radius:12px;border:1px solid rgba(42,33,24,.2);background:rgba(255,255,255,.5);font:inherit;font-size:14px;color:#111;resize:vertical;field-sizing:content;max-height:160px}" +
    ".ga-tk__note:focus{outline:none;border-color:#111;background:#fff}" +
    ".ga-tk__pills{display:grid;grid-template-columns:112px 96px 136px 96px;gap:6px;align-items:center}" +
    ".ga-tk__pills>*{width:100%;box-sizing:border-box;justify-content:center;overflow:hidden;text-overflow:ellipsis}" +
    ".ga-tk__pill{display:block !important;line-height:25px;text-align:center}" +
    ".ga-tk__pill{display:inline-flex;align-items:center;min-height:28px;padding:0 12px;border-radius:999px;border:1.5px solid rgba(42,33,24,.35);font-size:12px;font-weight:600;white-space:nowrap;color:#111}" +
    ".ga-tk__pills select{min-height:28px;height:28px;padding:0 10px;border-radius:999px;border:1.5px solid #111;background:transparent;font:inherit;font-size:12px;font-weight:700;color:#111;cursor:pointer;outline:none;box-shadow:none}" +
    ".ga-tk__pills select.is-arbeit{background:#E8A33D;border-color:#E8A33D;color:#111}" +
    ".ga-tk__pills select.is-erledigt{background:#111;color:#fff}" +
    ".ga-tk__pill.is-admin{background:#111;border-color:#111;color:#fff}" +
    "@media (max-width:600px){.ga-tk.is-row{grid-template-columns:61px minmax(0,1fr);row-gap:8px}.ga-tk.is-row>.ga-tk__shot,.ga-tk.is-row>.ga-tk__shotwrap{grid-row:1 / span 2}.ga-tk__pills{grid-column:2;grid-row:1;grid-template-columns:repeat(2,minmax(0,1fr))}.ga-tk__main{grid-column:2;grid-row:2}}" +
    ".ga-tk__shotwrap{position:relative;display:inline-block;width:61px;height:76px}" +
    ".ga-tk__x{position:absolute;left:-7px;top:-7px;width:22px;height:22px;border-radius:50%;border:0;background:#C7413B;color:#fff;font:700 15px/22px Inter,sans-serif;padding:0;cursor:pointer;z-index:1}" +
    ".ga-tk__shots{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 14px}" +
    ".ga-tk__shots .ga-tk__shot{cursor:default}" +
    ".ga-tkv{position:fixed;inset:0;z-index:10045;background:rgba(20,16,12,.8);display:flex;flex-direction:column;align-items:center;padding:16px;overflow-y:auto;gap:14px}" +
    ".ga-tkv img{max-width:min(100%,900px);border-radius:10px;display:block}" +
    ".ga-tkv__bar{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}" +
    ".ga-tkv__bar button{min-height:40px;padding:0 16px;border-radius:999px;border:0;background:#F3EEE4;color:#111;font:600 14px Inter,sans-serif;cursor:pointer}" +
    ".ga-tkv__one{display:flex;flex-direction:column;align-items:center;gap:8px}" +
    /* Bild fest 4 Schriftreihen hoch, Rechteck 4:5 */
    ".ga-cimg,.ga-rect{width:61px;height:76px;flex:none;align-self:flex-start;border-radius:10px;object-fit:cover;background:#E6DED0;display:grid;place-items:center;font-weight:700}" +
    ".ga-rectbtn{flex:none;align-self:flex-start;padding:0;border:0;background:none;cursor:pointer;border-radius:10px}" +
    ".ga-rectbtn.is-drop{outline:3px dashed #2A2118;outline-offset:2px}" +
    ".ga-photo{position:relative;width:160px;height:200px;margin:0 auto 12px}" +
    ".ga-photo img,.ga-photo span{width:100%;height:100%;border-radius:14px;object-fit:cover;background:#E6DED0;display:grid;place-items:center;font:700 48px/1 Inter,system-ui,sans-serif}" +
    ".ga-pen{position:absolute;right:-8px;bottom:-8px;width:40px;height:40px;border-radius:50%;border:0;background:#111;color:#fff;display:grid;place-items:center;cursor:pointer}" +
    ".ga-item.is-top{align-items:flex-start}" +
    "@media (max-width:600px){.ga-item.ga-circ{flex-wrap:wrap}.ga-circ .ga-copy{flex:1 1 calc(100% - 73px)}.ga-circ .ga-pill{margin-left:73px}}" +
    ".ga-filters{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 4px}" +
    ".ga-filters select{min-height:34px;padding:0 10px;border-radius:999px;border:1.5px solid #111;background:transparent;font:inherit;font-size:13px;font-weight:600;color:#111}" +
    ".ga-paused{opacity:.55}" +
    /* Circle-Aufzeichnungen: Markup und Klassen der App (go-rec-wheel, go-rec-detail, go-rec-round) */
    ".ga-rec .ga-info__card{width:min(100%,520px)}" +
    ".ga-pills{flex:none;align-self:center;display:flex;gap:6px}" +
    /* Pillen rechts als eigene Spalte: zweite Zeile (Gruppen) unter der ersten, Text links schrumpft statt zu überlappen */
    ".ga-pillbox{flex:none;align-self:center;display:flex;flex-direction:column;align-items:flex-start;gap:6px}" +
    ".ga-pillbox .ga-pills{align-self:flex-start}" +
    ".ga-pillgrid{flex:none;align-self:center;display:grid;grid-template-columns:repeat(3,116px);grid-auto-rows:34px;gap:6px}" +
    ".ga-pillgrid .ga-pill{width:100%;min-width:0;min-height:34px;padding:0 8px;overflow:hidden;text-overflow:ellipsis}" +
    "@media (max-width:600px){.ga-item:has(.ga-pills){flex-wrap:wrap}.ga-item:has(.ga-pills) .ga-copy{flex:1 1 calc(100% - 85px)}.ga-item .ga-pills{margin-left:73px}" +
    ".ga-item .ga-pillbox{margin-left:73px}.ga-item .ga-pillbox .ga-pills{margin-left:0}" +
    ".ga-item:has(.ga-pillgrid){flex-wrap:wrap}.ga-item:has(.ga-pillgrid) .ga-copy{flex:1 1 calc(100% - 85px)}" +
    ".ga-item .ga-pillgrid{margin-left:73px;flex:1 1 calc(100% - 73px);grid-template-columns:repeat(3,minmax(0,1fr))}}" +
    ".ga-rec .go-rec-detail__pts{text-align:center;font:600 28px/1.2 'Playfair Display',Georgia,serif;margin-top:4px}" +
    ".ga-rec .go-rec-detail__meta{text-align:center;font-size:13px;margin-bottom:6px}" +
    /* Dreh-Knöpfe: Tippen schaltet zum nächsten Wert */
    ".ga-filters select{max-width:220px}" +
    "@media (max-width:600px){.ga-filters.is-u{display:grid;grid-template-columns:1fr 1fr}.ga-filters.is-u select{max-width:none;width:100%;min-width:0;font-size:12px;padding:0 6px}}" +
    ".ga-filters select.is-on{background:#111;color:#fff}" +
    ".ga-us{margin:6px 0 2px}.ga-usbtn{display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:0 14px;border-radius:999px;border:1.5px solid #111;background:transparent;font:inherit;font-size:13px;font-weight:600;color:#111;cursor:pointer}" +
    ".ga-usbtn svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.ga-usbtn.is-open{background:#111;color:#fff}" +
    ".ga-uspanel{margin-top:8px;padding:10px;border:1px solid rgba(0,0,0,.12);border-radius:14px;background:#F3EEE4;box-shadow:0 6px 20px rgba(42,33,24,.08);max-width:440px}" +
    ".ga-usrow{display:grid;grid-template-columns:18px minmax(0,1.3fr) minmax(0,1fr) 24px 24px;gap:6px;align-items:center;margin-bottom:8px}" +
    ".ga-usno{font-size:12px;color:rgba(0,0,0,.45);text-align:center}" +
    ".ga-usrow select{min-height:34px;min-width:0;padding:0 8px;border-radius:10px;border:1px solid rgba(0,0,0,.2);background:#F3EEE4;font:inherit;font-size:13px;color:#111}" +
    ".ga-antools{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0 4px}.ga-antools .ga-filters{margin:0}" +
    ".ga-aninfo{flex:none;width:34px;height:34px;padding:0;border-radius:50%;border:1.5px solid #111;background:transparent;color:#111;font:italic 700 16px Georgia,serif;cursor:pointer}" +
    ".ga-info .ga-logrow{grid-template-columns:96px 1fr}" +
    ".ga-anpanel{max-width:620px}.ga-anrow{grid-template-columns:minmax(0,1.2fr) minmax(0,1fr) minmax(0,1fr) 24px}" +
    ".ga-anrow input{min-height:34px;min-width:0;padding:0 8px;border-radius:10px;border:1px solid rgba(0,0,0,.2);background:#F3EEE4;font:inherit;font-size:13px;color:#111;box-sizing:border-box;width:100%}" +
    ".ga-anempty{margin:0 0 8px;font-size:13px;color:rgba(42,33,24,.6)}" +
    ".ga-anchips{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 2px}.ga-anchip{min-height:30px;padding:0 12px;border-radius:999px;border:1px solid rgba(42,33,24,.3);background:transparent;color:#2A2118;font:inherit;font-size:13px;cursor:pointer}.ga-anchip b{font-weight:700}" +
    ".ga-tblwrap{overflow-x:auto;-webkit-overflow-scrolling:touch;margin:8px 0 10px;border:1px solid rgba(42,33,24,.14);border-radius:14px;background:#F3EEE4}" +
    ".ga-tbl{width:max-content;min-width:100%;border-collapse:collapse;font-size:13px;color:#2A2118}" +
    ".ga-tbl th{font:600 11px Inter,system-ui,sans-serif;text-transform:uppercase;letter-spacing:.04em;color:rgba(42,33,24,.62);text-align:left;padding:10px 10px 6px;white-space:nowrap}" +
    ".ga-tbl td{padding:10px;border-top:1px solid rgba(42,33,24,.14);vertical-align:top;max-width:220px;overflow-wrap:anywhere}" +
    ".ga-tbl th.num,.ga-tbl td.num{text-align:right;white-space:nowrap}.ga-tbl td.is-zero{color:rgba(42,33,24,.35)}" +
    ".ga-tbl td.name{font-weight:600;white-space:nowrap}.ga-tbl th:first-child,.ga-tbl td:first-child{position:sticky;left:0;background:#F3EEE4;z-index:1}" +
    ".ga-tbl tbody tr{cursor:pointer}.ga-tbl tbody tr:active td{background:#E9E1D2}" +
    ".ga-anlabels{white-space:nowrap}.ga-anlabel{display:inline-block;margin:0 4px 2px 0;padding:1px 8px;border-radius:999px;border:1px solid rgba(42,33,24,.3);font-size:11px}" +
    ".ga-log{text-align:left;margin:8px 0}.ga-logses{margin:0 0 14px}.ga-loghead{margin:0 0 4px;font-weight:700;font-size:13px}" +
    ".ga-logrow{display:grid;grid-template-columns:64px 1fr;gap:8px;margin:0;padding:4px 0;border-top:1px solid rgba(42,33,24,.1);font-size:13px}.ga-logrow span:first-child{color:rgba(42,33,24,.55);font-variant-numeric:tabular-nums}" +
    ".ga-logrow.is-fb{background:#E9E1D2;border-radius:8px;padding:6px}" +
    ".ga-usx{width:28px;height:28px;border:0;background:transparent;font-size:18px;line-height:1;color:rgba(0,0,0,.5);cursor:pointer;padding:0}" +
    ".ga-trash{margin-top:22px;padding-top:12px;border-top:1px solid rgba(42,33,24,.15)}.ga-trash .ga-item{opacity:.75}" +
    ".ga-ucount{font-size:13px;color:rgba(42,33,24,.65);margin:4px 0 0}" +
    ".ga-del{margin-left:6px;color:#C7413B;border-color:#C7413B}" +
    ".ga-wa{flex:none;min-height:36px;padding:0 14px;border-radius:999px;border:0;background:#128C7E;color:#fff;font:inherit;font-size:13px;font-weight:700;cursor:pointer;text-decoration:none;display:inline-grid;place-items:center}" +
    ".ga-item.is-sent{opacity:.5}" +
    ".ga-msg{display:block;white-space:pre-wrap;font-size:13px;color:rgba(42,33,24,.75);margin-top:2px}" +
    ".ga-bar{display:grid;grid-template-columns:31px 1fr 31px;align-items:center;gap:8px;padding:calc(10px + env(safe-area-inset-top,0px)) 16px 8px;position:relative}" +
    ".ga-bar h2{margin:0;text-align:center;font:600 22px/1.2 'Playfair Display',Georgia,serif}" +
    /* Desktop: Reiter statt Burger und Zurück-Pfeil; Schrift wie die Headline, Trennlinien dazwischen, Linie darunter */
    ".ga-tabs{display:none}" +
    "@media (min-width:900px){.ga-root .ga-bar{display:none}" +
    ".ga-tabs{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;overflow:visible;margin:0 0 14px;padding:calc(14px + env(safe-area-inset-top,0px)) 24px 0;border-bottom:1px solid rgba(42,33,24,.22)}" +
    ".ga-tabs::-webkit-scrollbar{display:none}" +
    ".ga-tabs button{flex:none;border:0;background:none;padding:6px 16px 12px;margin:0 0 -1px;border-bottom:2px solid transparent;color:rgba(42,33,24,.5);font-family:'Playfair Display',Georgia,serif !important;font-size:22px !important;font-weight:600 !important;line-height:1.2;white-space:nowrap;cursor:pointer}" +
    ".ga-tabs button:hover{color:#2A2118}.ga-tabs button.is-on{color:#2A2118;border-bottom-color:#2A2118}" +
    ".ga-tabs button.has-new::after,.ga-menu button.has-new::after{content:'';display:inline-block;width:8px;height:8px;margin:0 0 0 6px;border-radius:50%;background:#C7413B;vertical-align:super}" +
    ".ga-tabs .ga-tabsep{flex:none;width:1px;height:22px;margin-bottom:6px;background:rgba(42,33,24,.25)}" +
    ".ga-grp{position:relative;flex:none}" +
    ".ga-grpmenu{position:absolute;left:50%;transform:translateX(-50%);top:100%;z-index:4;min-width:210px;background:#F3EEE4;padding:6px 0;border:1px solid rgba(42,33,24,.12);border-radius:12px;box-shadow:0 16px 30px rgba(42,33,24,.18)}" +
    ".ga-grpmenu[hidden]{display:none}" +
    ".ga-tabs .ga-grpmenu button{display:block;width:100%;margin:0;padding:10px 18px;border:0;border-radius:0;color:#2A2118;font-family:Inter,system-ui,sans-serif !important;font-size:15px !important;font-weight:500 !important;line-height:1.3;text-align:left;white-space:nowrap}" +
    ".ga-tabs .ga-grpmenu button:hover{background:rgba(42,33,24,.06)}" +
    ".ga-tabs .ga-grpmenu button.is-on{font-weight:700 !important}" +
    ".ga-caret{font-size:13px;vertical-align:1px}}" +
    ".ga-round{width:31px;height:31px;padding:0;border:1px solid #2A2118;border-radius:50%;display:grid;place-items:center;background:transparent;color:#2A2118;cursor:pointer}" +
    ".ga-round.ga-burger{border:0;border-radius:0}" +
    ".ga-burger span{display:block;width:30px;height:2.5px;background:currentColor;border-radius:2px;box-shadow:0 -11px 0 currentColor,0 11px 0 currentColor}" +
    ".ga-menu{position:absolute;left:0;right:0;top:100%;z-index:3;background:#F3EEE4;padding:0 20px 10px;box-shadow:0 14px 24px rgba(42,33,24,.12)}" +
    ".ga-menu[hidden]{display:none}" +
    ".ga-menu button{display:block;width:100%;padding:14px 2px;border:0;border-bottom:1px solid rgba(42,33,24,.2);border-radius:0;background:transparent;color:#2A2118;font:500 16px/1.35 Inter,system-ui,sans-serif;text-align:right;cursor:pointer}" +
    ".ga-menu button.is-on{font-weight:700}" +
    ".ga-new{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:999px;background:#C7413B;color:#fff;font-size:11px;font-weight:700;vertical-align:2px}" +
    ".ga-req{display:inline-block;margin-top:3px;padding:2px 8px;border-radius:999px;border:1px solid #2A2118;font-size:12px;font-weight:600}" +
    ".ga-goal{display:block;margin-top:2px;font-size:13px;color:rgba(42,33,24,.75);text-decoration:underline;background:none;border:0;padding:0;font-family:inherit;cursor:pointer;text-align:left}" +
    ".ga-acts{display:flex;flex-direction:column;gap:6px;align-items:flex-end}" +
    ".ga-acts .ga-del{margin-left:0}" +
    ".ga-facebtn{flex:none;padding:0;border:0;background:none;border-radius:50%;cursor:pointer}" +
    ".ga-info{position:fixed;inset:0;z-index:10040;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(20,16,12,.42)}" +
    ".ga-info__card{width:min(100%,420px);max-height:88vh;overflow-y:auto;box-sizing:border-box;background:#F3EEE4;color:#2A2118;border-radius:22px;padding:20px 18px 14px;font-family:Inter,system-ui,sans-serif}" +
    ".ga-info__top{display:flex;flex-direction:column;align-items:center;gap:6px;margin-bottom:12px;text-align:center}" +
    ".ga-info__face{width:72px;height:72px;flex:none;border-radius:50%;object-fit:cover;background:#E6DED0;display:grid;place-items:center;font:700 28px/1 Inter,system-ui,sans-serif}" +
    ".ga-info .ga-info__name{margin:0;font:600 24px/1.15 'Playfair Display',Georgia,serif !important}" +
    ".ga-info .ga-info__nick{display:block;font:500 14px/1.3 Inter,system-ui,sans-serif !important;color:rgba(42,33,24,.65);margin-top:2px}" +
    ".ga-irow{display:grid;grid-template-columns:104px 1fr;gap:10px;padding:8px 0;border-top:1px solid rgba(42,33,24,.12);font-size:14px;line-height:1.4}" +
    ".ga-irow span{color:rgba(42,33,24,.6)}" +
    ".ga-irow b{font-weight:500;white-space:pre-wrap;overflow-wrap:anywhere}" +
    ".ga-irow a{color:inherit}" +
    ".ga-info__btns{display:grid;gap:8px;margin-top:14px}" +
    ".ga-info__btns button{min-height:46px;border-radius:999px;border:1.5px solid #111;background:transparent;color:#111;font:inherit;font-size:15px;font-weight:700;cursor:pointer}" +
    ".ga-info__btns button.is-dark{background:#111;color:#fff}" +
    ".ga-info__btns button.is-quiet{border:0;color:rgba(42,33,24,.7);font-weight:600}" +
    "@media (min-width:900px){.cp .cp-body{max-width:760px;margin:0 auto;width:100%;box-sizing:border-box}.cp.ga-root .cp-body{max-width:1280px}}";

  function ensureCss() {
    if (document.getElementById("ga-css")) return;
    var s = document.createElement("style");
    s.id = "ga-css";
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function me() {
    return host && host.sessionAccount ? String(host.sessionAccount.id) : "";
  }

  function seenKey() {
    return "gogogo_admin_seen_" + me();
  }

  function lastSeen() {
    try {
      return localStorage.getItem(seenKey()) || "";
    } catch (e) {
      return "";
    }
  }

  function markSeen() {
    try {
      localStorage.setItem(seenKey(), new Date().toISOString());
    } catch (e) {}
  }

  function load() {
    var fb = host.rest("go_feedback?select=id,account_id,name,text,created_at&order=created_at.desc&limit=50")
      .catch(function () { return []; });
    return Promise.all([host.rest("rpc/go_admin_inbox", { method: "POST", body: { p_limit: 80 } }), fb])
      .then(function (r) {
        var data = r[0] || {};
        data.feedback = r[1] || [];
        return data;
      });
  }

  function items(data) {
    var list = [];
    ((data && data.accounts) || []).forEach(function (a) {
      list.push({ kind: "account", at: a.at, a: a });
    });
    ((data && data.bookings) || []).forEach(function (b) {
      list.push({ kind: b.type === "coach_offer" ? "coach" : "booking", at: b.at, a: b });
    });
    ((data && data.feedback) || []).forEach(function (f) {
      list.push({ kind: "feedback", at: f.created_at, a: { name: f.name, account_id: f.account_id, text: f.text } });
    });
    list.sort(function (x, y) { return String(y.at).localeCompare(String(x.at)); });
    return list;
  }

  function unread(h) {
    host = h || host;
    if (!host) return Promise.resolve(0);
    var since = lastSeen();
    /* offene Meldungen zählen immer mit, bis sie erledigt sind */
    var rep = host.rest("rpc/go_admin_reports", { method: "POST", body: {} }).then(function (r) { return (r || []).length; }).catch(function () { return 0; });
    return Promise.all([load().then(function (data) {
      if (!since) return 0; /* erstes Öffnen: alles gilt als gelesen, sonst 100+ Altlasten */
      return items(data).filter(function (it) { return String(it.at) > since; }).length;
    }).catch(function () { return 0; }), rep]).then(function (n) { return n[0] + n[1]; });
  }

  function when(at) {
    var d = new Date(at);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", timeZone: "Europe/Berlin" }) +
      " · " + d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
  }

  function face(a) {
    if (a.photo_url) return '<img class="ga-face" src="' + esc(a.photo_url) + '" alt="" />';
    return '<span class="ga-face">' + esc(String(a.name || "?").slice(0, 1)) + "</span>";
  }

  function trainerOf(id) {
    var acc = (st.accounts || []).filter(function (a) { return String(a.account_id) === String(id); })[0];
    return !!(acc && acc.is_trainer);
  }

  /* Coach-Rolle vergeben nur nach eigener Anfrage („möchte Coach werden“); bestehende Coaches können entzogen werden */
  function coachRequested(id) {
    return ((st.data && st.data.bookings) || []).some(function (b) {
      return b && b.type === "coach_offer" && String(b.account_id) === String(id);
    });
  }
  /* Coach-Stufen (go-coach-self.sql): selbst angemeldet → Admin gibt blaues c (verifiziert, Coachees möglich) */
  function coachInfo(id) { return (st.coachInfo && st.coachInfo[String(id)]) || {}; }
  function loadCoachInfo() {
    st.coachInfo = {};
    var ids = (st.accounts || []).map(function (a) { return a.account_id; }).filter(Boolean);
    if (!ids.length) return;
    var base = "go_accounts?id=in.(" + ids.join(",") + ")&select=";
    var more = ",serial_number,invite_code,phone,whatsapp_phone,about_me,training_goal,trainer_id,workout_places,photo_url";
    host.rest(base + "id,nickname,coach_self_at,coach_verified_at,paused_at,seen_at,ffc_seen_at,is_admin,created_at,max_groups" + more)
      .catch(function () { return host.rest(base + "id,nickname,coach_self_at,coach_verified_at,paused_at,seen_at,ffc_seen_at,is_admin,created_at" + more); })
      .catch(function () { return host.rest(base + "id,nickname,coach_self_at,coach_verified_at,paused_at" + more); })
      .catch(function () { return host.rest(base + "id,nickname,coach_self_at,coach_verified_at" + more); })
      .catch(function () { return host.rest(base + "id,nickname"); })
      .then(function (rows) {
        if (!st) return;
        (rows || []).forEach(function (r) { st.coachInfo[String(r.id)] = r; });
        if (st.tab === "coaches" || st.tab === "news" || st.tab === "wa") paint();
      })
      .catch(function () {});
  }
  function coachBtn(id) {
    var on = trainerOf(id);
    var ci = coachInfo(id);
    /* zertifizierter Coach: blaue Pille, ohne „c“ */
    if (ci.coach_verified_at) return '<button type="button" class="ga-act is-on is-blue" data-ga-vc="' + esc(id) + '" data-on="1">Coach</button>';
    if (on || ci.coach_self_at) return '<button type="button" class="ga-act' + (on ? " is-on" : "") + '" data-ga-vc="' + esc(id) + '">Coach' + (on ? " ✓" : "") + "</button>";
    if (!coachRequested(id)) return "";
    return '<button type="button" class="ga-act" data-ga-req="' + esc(id) + '">Anfrage Coach</button>';
  }

  /* ---------- Inspiration (go_inspiration): Einreichungen prüfen, freigeben, ablehnen, Profil verknüpfen, Reihenfolge ---------- */
  var INSP_ST = { entwurf: "Entwurf", eingereicht: "Eingereicht", veroeffentlicht: "Veröffentlicht", abgelehnt: "Abgelehnt" };
  function loadInspiration() {
    st.insp = "loading";
    return host.rest("go_inspiration?select=id,name,headline,status,published,sort,account_id,updated_at,photos,film_url,review_note,pending_at&order=sort.asc,updated_at.desc&limit=300")
      .then(function (r) { if (!st) return; st.insp = r || []; var ids = st.insp.map(function (x) { return x.account_id; }).filter(Boolean);
        if (!ids.length) { paint(); return; }
        return host.rest("go_accounts?id=in.(" + ids.join(",") + ")&select=id,name,nickname").then(function (a) { st.inspAcc = {}; (a || []).forEach(function (x) { st.inspAcc[x.id] = x; }); paint(); }); })
      .catch(function () { if (st) { st.insp = "error"; paint(); } });
  }
  function paintInspiration() {
    var l = st.insp;
    if (!l) { loadInspiration(); return '<p class="cp-hint">Lädt …</p>'; }
    if (l === "loading") return '<p class="cp-hint">Lädt …</p>';
    if (l === "error") return '<p class="cp-hint">Laden ging nicht (go-inspiration.sql?).</p>';
    var rank = { eingereicht: 0, entwurf: 1, abgelehnt: 2, veroeffentlicht: 3 };
    var list = l.slice().sort(function (a, b) { return ((b.pending_at ? 1 : 0) - (a.pending_at ? 1 : 0)) || (rank[a.status] - rank[b.status]) || (a.sort - b.sort) || String(b.updated_at).localeCompare(String(a.updated_at)); });
    var pubs = l.filter(function (x) { return x.published; }).sort(function (a, b) { return (a.sort - b.sort) || String(b.updated_at).localeCompare(String(a.updated_at)); });
    function b(act, id, label, dark) { return '<button type="button" class="ga-act' + (dark ? " is-on" : "") + '" data-gin="' + act + '" data-id="' + esc(id) + '">' + label + "</button>"; }
    return '<p class="cp-hint">Eingereichte Porträts zuerst. Inhalt bearbeiten: Öffnen. Reihenfolge gilt für die Liste unter Plus → Inspiration.</p>' +
      '<div class="ga-tk__top">' + b("new", "", "Neuer Beitrag (extern)", true) + "</div>" +
      (list.length ? list.map(function (r) {
        var acc = r.account_id && st.inspAcc ? st.inspAcc[r.account_id] : null;
        var img = (r.photos || [])[0];
        var pi = pubs.indexOf(r);
        return '<div class="ga-item" style="align-items:flex-start">' +
          (img ? '<img class="ga-face" src="' + esc(img) + '" alt="" style="border-radius:8px" />' : '<span class="ga-face" style="border-radius:8px">' + esc(String(r.name || "?").slice(0, 1)) + "</span>") +
          '<div class="ga-copy"><p><b>' + esc(r.headline || r.name || "?") + "</b></p>" +
          '<span class="ga-when">' + (r.pending_at ? "<b>Änderung eingereicht</b> · " : "") + esc(INSP_ST[r.status] || r.status) + (r.headline ? " · " + esc(r.name) : "") + (r.film_url ? " · Film" : "") + " · " + esc(when(r.updated_at)) +
          " · Profil: " + (acc ? esc(acc.name || "") + (acc.nickname ? " @" + esc(acc.nickname) : "") : "extern, ohne Konto") + "</span>" +
          (r.status === "abgelehnt" && r.review_note ? '<span class="ga-msg">Begründung: ' + esc(r.review_note) + "</span>" : "") +
          '<div class="ga-acts" style="margin-top:8px;flex-wrap:wrap">' +
          b("open", r.id, "Öffnen") + b("edit", r.id, "Bearbeiten") +
          (r.pending_at ? b("pend", r.id, "Änderung prüfen", true) + b("pendno", r.id, "Änderung ablehnen") : "") +
          (r.published ? b("unpub", r.id, "Zurückziehen") : b("pub", r.id, r.status === "eingereicht" ? "Freigeben" : "Veröffentlichen", true)) +
          (r.status === "eingereicht" ? b("reject", r.id, "Ablehnen") : "") +
          b("link", r.id, acc ? "Profil ändern" : "Mit Konto verknüpfen") +
          (r.published && pi > 0 ? b("up", r.id, "↑") : "") + (r.published && pi >= 0 && pi < pubs.length - 1 ? b("down", r.id, "↓") : "") +
          "</div></div></div>";
      }).join("") : '<p class="cp-hint">Noch keine Beiträge.</p>');
  }
  /* Warteliste: Anmeldungen von der Startseite gogogo.social (go_waitlist) */
  var WL_INT = { buddy: "Sport mit anderen", plan: "Plan für den Alltag", zirkel: "Zirkeltraining" };
  var WL_ST = { neu: "Neu", kontaktiert: "Kontaktiert", eingeladen: "Eingeladen" };
  function loadWaitlist() {
    st.wl = "loading";
    return host.rest("go_waitlist?select=*&order=created_at.desc&limit=500")
      .then(function (rows) { if (st) { st.wl = rows || []; paint(); } })
      .catch(function () { if (st) { st.wl = []; paint(); } });
  }
  function paintWaitlist() {
    if (!st.wl) { loadWaitlist(); return '<p class="cp-hint">Lädt …</p>'; }
    if (st.wl === "loading") return '<p class="cp-hint">Lädt …</p>';
    if (!st.wl.length) return '<p class="cp-hint">Noch keine Anmeldungen. Eintragen geht auf gogogo.social unter „Dabei sein“. Mit ?ref=Name im Link ist die Empfehlung vorausgefüllt.</p>';
    var cnt = { buddy: 0, plan: 0, zirkel: 0 };
    st.wl.forEach(function (r) { (r.interests || []).forEach(function (k) { if (cnt[k] != null) cnt[k]++; }); });
    return '<p class="cp-hint">' + st.wl.length + " Anmeldungen · A Sport mit anderen " + cnt.buddy + " · B Plan " + cnt.plan + " · C Zirkel " + cnt.zirkel + "</p>" +
      st.wl.map(function (r) {
        var c = String(r.contact || ""), mail = c.indexOf("@") > 0;
        var digits = c.replace(/[^\d+]/g, "").replace(/^00/, "+").replace(/^0/, "+49");
        var link = mail ? "mailto:" + c : "https://wa.me/" + digits.replace(/^\+/, "");
        var b = function (st2, label) { return '<button type="button" class="ga-act' + (r.status === st2 ? " is-on" : "") + '" data-ga-wl="' + esc(r.id) + '|' + st2 + '">' + label + "</button>"; };
        return '<div class="ga-item" style="align-items:flex-start"><div class="ga-copy">' +
          "<p><b>" + esc(r.name) + "</b>" + (r.status === "neu" ? ' <span class="ga-new">neu</span>' : "") + "</p>" +
          '<span class="ga-when">' + (r.interests || []).map(function (k) { return esc(WL_INT[k] || k); }).join(" · ") + "</span>" +
          '<span class="ga-when"><a href="' + esc(link) + '" target="_blank" rel="noopener">' + esc(c) + "</a>" +
          (r.phone ? ' · <a href="https://wa.me/' + esc(String(r.phone).replace(/[^\d+]/g, "").replace(/^00/, "+").replace(/^0/, "+49").replace(/^\+/, "")) + '" target="_blank" rel="noopener">WhatsApp ' + esc(r.phone) + "</a>" : "") +
          (r.code_sent ? " · Code verschickt" : "") +
          (r.referred_by ? " · empfohlen von " + esc(r.referred_by) : "") + " · " + esc(when(r.created_at)) +
          (r.source && r.source !== "start" ? " · " + esc(r.source) : "") + "</span></div>" +
          '<div class="ga-acts">' + b("kontaktiert", "Kontaktiert") + b("eingeladen", "Eingeladen") + "</div></div>";
      }).join("");
  }
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-ga-wl]") : null;
    if (!t || !st || !st.root || !st.root.contains(t)) return;
    e.stopPropagation();
    var parts = t.getAttribute("data-ga-wl").split("|"), r = (st.wl || []).filter(function (x) { return String(x.id) === parts[0]; })[0];
    if (!r || !global.GoDialog) return;
    var next = r.status === parts[1] ? "neu" : parts[1];
    GoDialog.confirm(r.name + " auf „" + WL_ST[next] + "“ setzen?", { ok: "Speichern", cancel: "Abbrechen", row: true }).then(function (yes) {
      if (!yes) return;
      host.rest("go_waitlist?id=eq." + encodeURIComponent(r.id), { method: "PATCH", prefer: "return=minimal", body: { status: next } })
        .then(function () { if (host.toast) host.toast(WL_ST[next]); return loadWaitlist(); })
        .catch(function () { if (host.toast) host.toast("Ging nicht"); });
    });
  });

  function inspPatch(id, body, msg) {
    body.updated_at = new Date().toISOString();
    return host.rest("go_inspiration?id=eq." + encodeURIComponent(id), { method: "PATCH", prefer: "return=minimal", body: body })
      .then(function () { if (msg && host.toast) host.toast(msg); return loadInspiration(); })
      .catch(function () { if (host.toast) host.toast("Ging nicht"); });
  }
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-gin]") : null;
    if (!t || !st || !st.root || !st.root.contains(t)) return;
    var a = t.getAttribute("data-gin"), id = t.getAttribute("data-id");
    var r = (Array.isArray(st.insp) ? st.insp : []).filter(function (x) { return String(x.id) === String(id); })[0];
    if (a === "new" || a === "edit" || a === "open" || a === "pend") {
      if (!host.openInspiration) return;
      host.openInspiration(a === "new" ? null : id, a === "open" ? "view" : a === "pend" ? "pending" : "edit", function () { loadInspiration(); });
      return;
    }
    if (!r || !global.GoDialog) return;
    if (a === "pub") {
      GoDialog.confirm((r.headline || r.name) + " veröffentlichen?", { body: "Danach sehen alle den Beitrag unter Plus → Inspiration.", ok: "Veröffentlichen", cancel: "Abbrechen" })
        .then(function (yes) { if (yes) inspPatch(id, { published: true, status: "veroeffentlicht", review_note: null }, "Veröffentlicht"); });
    } else if (a === "unpub") {
      GoDialog.confirm((r.headline || r.name) + " zurückziehen?", { body: "Der Beitrag ist dann nur noch für Admins und die Person selbst sichtbar.", ok: "Zurückziehen", cancel: "Abbrechen" })
        .then(function (yes) { if (yes) inspPatch(id, { published: false, status: "entwurf" }, "Zurückgezogen"); });
    } else if (a === "pendno") {
      GoDialog.prompt("Warum lehnst Du die Änderung ab? Die Person sieht die Begründung, die bisherige Fassung bleibt online.", "", { multiline: true, ok: "Ablehnen", cancel: "Abbrechen" })
        .then(function (why) { if (why !== null) inspPatch(id, { pending: null, pending_at: null, review_note: String(why || "").trim() || null }, "Änderung abgelehnt"); });
    } else if (a === "reject") {
      GoDialog.prompt("Warum lehnst Du ab? Die Person sieht die Begründung.", "", { multiline: true, ok: "Ablehnen", cancel: "Abbrechen" })
        .then(function (why) { if (why !== null) inspPatch(id, { published: false, status: "abgelehnt", review_note: String(why || "").trim() || null }, "Abgelehnt"); });
    } else if (a === "link") {
      GoDialog.prompt("Profil suchen: Vorname oder Nickname", "", { ok: "Suchen", cancel: "Abbrechen" }).then(function (q) {
        q = String(q || "").trim();
        if (!q) return;
        var like = encodeURIComponent("*" + q.replace(/[*,()]/g, "") + "*");
        host.rest("go_accounts?or=(name.ilike." + like + ",nickname.ilike." + like + ")&deleted_at=is.null&select=id,name,nickname&limit=12").then(function (list) {
          var opts = (list || []).map(function (x) { return { label: (x.name || "?") + (x.nickname ? " @" + x.nickname : ""), value: x.id }; });
          if (r.account_id) opts.push({ label: "Verknüpfung lösen", value: "__none" });
          if (!opts.length) { GoDialog.alert("Niemand gefunden."); return; }
          GoDialog.choose("Mit welchem Profil verknüpfen?", opts).then(function (v) {
            if (!v) return;
            var acc = (list || []).filter(function (x) { return x.id === v; })[0];
            GoDialog.confirm(v === "__none" ? "Verknüpfung lösen?" : "Mit " + (acc ? acc.name : "diesem Profil") + " verknüpfen?", { ok: "Speichern", cancel: "Abbrechen" })
              .then(function (yes) { if (yes) inspPatch(id, { account_id: v === "__none" ? null : v }, "Gespeichert"); });
          });
        });
      });
    } else if (a === "up" || a === "down") {
      var pubs = st.insp.filter(function (x) { return x.published; }).sort(function (x, y) { return (x.sort - y.sort) || String(y.updated_at).localeCompare(String(x.updated_at)); });
      var i = pubs.indexOf(r), j = a === "up" ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= pubs.length) return;
      var tmp = pubs[i]; pubs[i] = pubs[j]; pubs[j] = tmp;
      /* Reihenfolge neu durchnummerieren (10er-Schritte), nur geänderte speichern */
      Promise.all(pubs.map(function (x, k) {
        var want = (k + 1) * 10;
        if (x.sort === want) return null;
        return host.rest("go_inspiration?id=eq." + encodeURIComponent(x.id), { method: "PATCH", prefer: "return=minimal", body: { sort: want } });
      })).then(loadInspiration).catch(function () { if (host.toast) host.toast("Ging nicht"); });
    }
  });

  /* Gemeldete Bubble-Nachrichten (go-bubble-chat.sql): Nachricht, Person, Sperren */
  function loadReports() {
    st.reports = "loading";
    return host.rest("rpc/go_admin_reports", { method: "POST", body: {} })
      .then(function (rows) { if (st) { st.reports = rows || []; paint(); } })
      .catch(function () { if (st) { st.reports = []; paint(); } });
  }
  function paintReports() {
    if (!st.reports) { loadReports(); return '<p class="cp-hint">Lädt …</p>'; }
    if (st.reports === "loading") return '<p class="cp-hint">Lädt …</p>';
    if (!st.reports.length) return '<p class="cp-hint">Keine offenen Meldungen. Gemeldet werden kann über ••• am Event, „Person melden“ im Profil und lange Drücken auf Bubble-Nachrichten.</p>';
    return '<p class="cp-hint">Offene Meldungen. Nach Nutzungsbedingungen §10: zeitnah prüfen, Maßnahme der betroffenen Person begründen.</p>' + st.reports.map(function (r) {
      var a = { name: r.author_name, photo_url: r.author_photo };
      var media = r.media_url
        ? (/\.(mp4|mov|webm)(\?|$)/i.test(r.media_url)
            ? '<video src="' + esc(r.media_url) + '" controls playsinline preload="metadata" style="display:block;width:100%;max-height:220px;margin-top:6px;border-radius:10px"></video>'
            : '<img src="' + esc(r.media_url) + '" alt="" style="display:block;max-width:100%;max-height:220px;margin-top:6px;border-radius:10px" />')
        : "";
      var what = r.kind === "profile" ? "Profil" : r.kind === "event" ? "Event" + (r.event_title ? ": " + r.event_title : "") : "Bubble-Nachricht";
      return '<div class="ga-item" style="align-items:flex-start">' + face(a) +
        '<div class="ga-copy"><p><b>' + esc(r.author_name || "?") + "</b>" + (r.author_blocked_at ? ' <span class="ga-new">gesperrt</span>' : "") + "</p>" +
        '<span class="ga-when"><b>' + esc(what) + "</b>" + (r.reason ? " · " + esc(r.reason) : "") + "</span>" +
        (r.body ? '<span class="ga-msg" style="white-space:pre-wrap">„' + esc(r.body) + '“</span>' : "") + media +
        '<span class="ga-when">Gemeldet von ' + esc(r.reporter_name || "?") + " · " + esc(when(r.created_at)) +
        " · dabei seit " + esc(when(r.author_since)) + " · " + esc(String(r.author_messages || 0)) + " Nachrichten · " +
        esc(String(r.author_reports || 0)) + " Meldungen</span></div>" +
        '<div class="ga-acts">' +
        (r.author_blocked_at ? "" : '<button type="button" class="ga-act ga-del" data-ga-block="' + esc(r.author_id) + '" data-ga-name="' + esc(r.author_name || "") + '">Sperren</button>') +
        '<button type="button" class="ga-act" data-ga-rdone="' + esc(r.id) + '">Erledigt</button></div></div>';
    }).join("");
  }
  function blockUser(id, name) {
    if (!global.GoDialog) return;
    GoDialog.confirm((name || "Diese Person") + " sperren? Alle Bubble-Nachrichten werden ausgeblendet, schreiben geht nicht mehr.", { ok: "Sperren", cancel: "Abbrechen" })
      .then(function (yes) {
        if (!yes) return;
        host.rest("rpc/go_admin_block_user", { method: "POST", body: { p_id: id, p_block: true } })
          .then(function () { if (host.toast) host.toast("Gesperrt"); return loadReports(); })
          .catch(function () { if (host.toast) host.toast("Sperren ging nicht"); });
      });
  }
  /* Suche nach Nickname und Vorname (Nachrichten, Nutzer, Erinnerungen); Eingabe zeichnet die Liste neu, Fokus bleibt */
  function qOf(tab) { st.q = st.q || {}; return st.q[tab] || (st.q[tab] = { nick: "", first: "" }); }
  function searchBar(tab) {
    var q = qOf(tab);
    return '<div class="ga-search"><input type="search" data-ga-q="' + tab + '|nick" placeholder="Nickname" value="' + esc(q.nick) + '" autocomplete="off" />' +
      '<input type="search" data-ga-q="' + tab + '|first" placeholder="Vorname" value="' + esc(q.first) + '" autocomplete="off" /></div>';
  }
  function norm(x) { return String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function qMatch(tab, id, name) {
    var q = qOf(tab);
    if (q.first && norm(String(name || "").split(" ")[0]).indexOf(norm(q.first)) !== 0) return false;
    if (q.nick && norm(coachInfo(String(id || "")).nickname).indexOf(norm(q.nick).replace(/^@/, "")) < 0) return false;
    return true;
  }
  /* Dropdown-Filter für Nachrichten und Tickets: groups = [[key, label, [[value, label], …]], …] */
  function nfOf(scope) { st.nf = st.nf || {}; return st.nf[scope] || (st.nf[scope] = {}); }
  function selBar(scope, groups, n, total, noun) {
    var f = nfOf(scope);
    var on = groups.some(function (g) { return f[g[0]]; });
    return '<div class="ga-filters is-u">' + groups.map(function (g) {
      return '<select data-ga-nf="' + scope + "|" + g[0] + '" aria-label="' + esc(g[1]) + '"' + (f[g[0]] ? ' class="is-on"' : "") + '><option value="">' + esc(g[1]) + ": alle</option>" +
        g[2].map(function (o) { return '<option value="' + esc(o[0]) + '"' + (f[g[0]] === o[0] ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select>";
    }).join("") + "</div>" +
      '<p class="ga-ucount">' + n + " von " + total + " " + noun + (on ? ' · <button type="button" class="ga-link" data-ga-nfreset="' + scope + '">Filter zurücksetzen</button>' : "") + "</p>";
  }
  function uniq(arr) {
    var seen = {};
    return arr.filter(function (x) { if (!x || seen[x]) return false; seen[x] = 1; return true; });
  }
  var NEWS_KIND = [["account", "Neu dabei"], ["feedback", "Feedback"], ["coach", "Coach-Anfrage"], ["booking", "Buchung"]];
  function paintNews() {
    var since = st.seenBefore;
    var all = items(st.data);
    var f = nfOf("news");
    var now = Date.now(), DAY = 864e5;
    function age(at) { var t = new Date(at).getTime(); return isNaN(t) ? 1e12 : now - t; }
    if (!st.coachInfo) loadCoachInfo();
    var list = all.filter(function (it) {
      if (!qMatch("news", it.a.account_id, it.a.name)) return false;
      if (f.kind && it.kind !== f.kind) return false;
      if (f.type && !(it.kind === "booking" && String(it.a.type) === f.type)) return false;
      if (f.who && String(it.a.name || "") !== f.who) return false;
      if (f.time === "d1" && age(it.at) > DAY) return false;
      if (f.time === "d7" && age(it.at) > 7 * DAY) return false;
      if (f.time === "d30" && age(it.at) > 30 * DAY) return false;
      if (f.time === "old" && age(it.at) <= 30 * DAY) return false;
      var isNew = since && String(it.at) > since;
      if (f.seen === "new" && !isNew) return false;
      if (f.seen === "old" && isNew) return false;
      return true;
    });
    var types = uniq(all.filter(function (it) { return it.kind === "booking"; }).map(function (it) { return String(it.a.type || ""); }));
    var bar = selBar("news", [
      ["kind", "Art", NEWS_KIND],
      ["type", "Buchung", types.map(function (t) { return [t, TYPE_TITLE[t] || t]; })],
      ["time", "Zeitraum", [["d1", "letzte 24 Stunden"], ["d7", "letzte 7 Tage"], ["d30", "letzte 30 Tage"], ["old", "älter als 30 Tage"]]],
      ["who", "Person", uniq(all.map(function (it) { return String(it.a.name || ""); })).sort(function (x, y) { return x.localeCompare(y, "de"); }).map(function (x) { return [x, x]; })],
      ["seen", "Status", [["new", "neu"], ["old", "gelesen"]]]
    ], f.kind === "report" ? 0 : list.length, all.length, "Nachrichten");
    var showReports = false; /* Meldungen haben einen eigenen Reiter */
    if (f.kind === "report") list = [];
    var compose = (showReports ? paintReports() : "") + '<div class="ga-tk__top"><button type="button" class="ga-btn5" data-ga-broadcast="1">Mitteilung an alle</button></div>' +
      '<p class="cp-hint">Erscheint bei allen einmal mittig in Aktuell. Tippen schließt. Neue öffentliche Wochenpläne melden sich von selbst.</p>';
    compose += searchBar("news") + bar;
    if (!list.length) return compose + (f.kind === "report" ? "" : '<p class="cp-hint">' + (all.length ? "Nichts gefunden." : "Noch keine Nachrichten.") + "</p>");
    return compose + list.map(function (it) {
      var a = it.a;
      var name = "<b>" + esc(a.name || "Jemand") + "</b>";
      var text;
      var act = "";
      if (it.kind === "account") text = name + " ist neu dabei";
      else if (it.kind === "feedback") text = name + " schreibt Feedback:<span class=\"ga-msg\" style=\"white-space:pre-wrap\">" + esc(a.text) + "</span>";
      else if (it.kind === "coach") {
        text = name + " möchte Coach werden";
        act = coachBtn(a.account_id);
      } else text = name + " hat " + esc(a.title || TYPE_TITLE[a.type] || a.type || "etwas") + " gebucht";
      var isNew = since && String(it.at) > since;
      return '<div class="ga-item' + (isNew ? " is-new" : "") + '">' + face(a) +
        '<div class="ga-copy"><p>' + text + '</p><span class="ga-when">' + esc(when(it.at)) + "</span></div>" + act + "</div>";
    }).join("");
  }

  /* Gruppe und Circle je Nutzer (go-admin-circles.sql) */
  /* Wochenplan, Stempelkarten, Gruppen, Circles, Doubles je Nutzer (go-admin-user-extras.sql) */
  function loadExtras() {
    st.extras = {};
    host.rest("rpc/go_admin_user_extras", { method: "POST", body: {} })
      .then(function (r) { if (st) { st.extras = r || {}; st.extrasOk = true; if (st.tab === "coaches") paint(); } })
      .catch(function () {});
  }
  function extrasOf(id) { return (st.extras && st.extras[String(id)]) || null; }
  /* HYROX Doubles aller Circles (go-hyrox-doubles.sql), für Admin → Nutzer → Aufzeichnungen */
  function loadHxd() {
    st.hxd = [];
    /* Termine mit Stationen (go-hyrox-eintragen.sql); ohne die Tabelle gilt die Voreinstellung im Code */
    host.rest("go_hyrox_events?select=*").then(function (ev) {
      if (global.GoHyroxDoubles && GoHyroxDoubles.setEvents) GoHyroxDoubles.setEvents(ev);
    }).catch(function () {});
    return host.rest("go_hyrox_doubles?select=*&order=day.desc&limit=2000")
      .then(function (rows) { if (st) { st.hxd = rows || []; if (st.tab === "coaches") paint(); } })
      .catch(function () {});
  }
  /* Alle Zirkeltraining-Workouts je Person, vergangen und geplant (go-admin-circle-workouts.sql) */
  function loadCw() {
    st.cw = [];
    st.cwLoaded = false;
    return host.rest("rpc/go_admin_circle_workouts", { method: "POST", body: {} })
      .then(function (rows) {
        if (!st) return;
        st.cw = rows || [];
        st.cwLoaded = true;
        st.cwLabels = {};
        st.cw.forEach(function (r) { st.cwLabels[r.day + "|" + (r.circle_id || "")] = dayDe(r.day) + " · " + (r.circle_name || "Circle"); });
        if (st.tab === "coaches") paint();
      })
      .catch(function () { if (st) st.cwLoaded = "missing"; });
  }
  function todayBerlin() { return berlinDay(new Date().toISOString()); }
  function cwOf(id) {
    var seen = {};
    return (st.cw || []).filter(function (r) {
      if (String(r.account_id) !== String(id)) return false;
      var k = r.day + "|" + (r.circle_id || "");
      if (seen[k]) return false;
      seen[k] = 1;
      return true;
    });
  }
  function cwFuture(id) {
    var t = todayBerlin();
    return cwOf(id).filter(function (r) { return r.day >= t; }).sort(function (x, y) { return String(x.starts_at).localeCompare(String(y.starts_at)); });
  }
  function noteVal(note, key) {
    var m = String(note || "").match(new RegExp("(?:^|\\|)" + key + "=([^|]*)"));
    return m ? decodeURIComponent(m[1]) : "";
  }
  /* Anstehendes Workout eines Termins (Schlüssel Tag|Circle): Stationen aus dem HYROX-Termin, sonst Runden aus dem Event */
  function nextInfo(key) {
    var parts = key.split("|"), day = parts[0], cid = parts[1] || "";
    var ev = (st.cw || []).filter(function (r) { return r.day === day && String(r.circle_id || "") === cid; })
      .sort(function (x, y) { return (x.note ? 0 : 1) - (y.note ? 0 : 1); })[0] || {};
    var H = global.GoHyroxDoubles;
    var CS = global.GoCircleSheet;
    var keys = CS ? CS.noteStations(ev.note) : [];
    var stations = keys.length ? CS.labels(keys) : H ? H.plan({ day: day, circle_id: cid, results: {} }).map(function (x) { return x.label; }) : [];
    var work = Number(noteVal(ev.note, "work")) || 0, pause = Number(noteVal(ev.note, "pause")) || 0;
    var rounds = Number(noteVal(ev.note, "rounds")) || stations.length || 8;
    var when = ev.starts_at ? shortDay(ev.starts_at) + ", " + new Date(ev.starts_at).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" }) : dayDe(day);
    var mm = function (sec) { return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0"); };
    return {
      day: day, circle: cid, stations: stations.length ? stations : null, rounds: rounds, eventId: ev.event_id || null, note: ev.note || "",
      title: "Anstehendes Workout",
      sub: [when, ev.circle_name || "", ev.mode === "double" ? "Double" : ev.mode ? "Single" : "", work ? mm(work) + " Arbeit" + (pause ? " / " + mm(pause) + " Pause" : "") : ""].filter(Boolean).join(" · ")
    };
  }
  /* Letztes Workout vor dem Termin: HYROX Double mit Werten (gleicher Circle zuerst) */
  function lastInfo(id, beforeDay, cid, ffc) {
    var H = global.GoHyroxDoubles;
    var rows = hxdOf(id).filter(function (r) { return r.day < beforeDay; })
      .sort(function (x, y) { return (String(y.circle_id) === cid) - (String(x.circle_id) === cid) || String(y.day).localeCompare(String(x.day)); });
    var r = rows[0];
    /* FFC-Training aus der App (go_ffc_sessions.lines), wenn es jünger ist als das letzte HYROX Double */
    var f = (ffc || []).filter(function (x) { return String(x.account_id) === String(id) && x.day < beforeDay && (x.lines || []).length; })[0];
    if (f && (!r || f.day >= r.day)) {
      var mm = function (sec) { return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0"); };
      return {
        sub: [dayDe(f.day), "Zirkeltraining", (f.rounds ? f.rounds + " Runden" : ""), f.work_sec ? mm(f.work_sec) + " Arbeit" : ""].filter(Boolean).join(" · "),
        total: f.points,
        rows: f.lines.map(function (l) {
          var lab = String(l.label || "").replace(/^R\d+\s*·\s*/, "");
          var m = String(l.value || "").match(/^(.*?)\s*·\s*(\d+)\s*P$/);
          return { label: lab, value: m ? m[1] : String(l.value || ""), points: m ? Number(m[2]) : null };
        })
      };
    }
    if (!r || !H) return null;
    var names = String(r.team || "").split(/\s*&\s*/);
    var mi = (r.account_ids || []).map(String).indexOf(String(id));
    var partner = names[mi === 0 ? 1 : 0] || "";
    var cname = ((st.cw || []).filter(function (x) { return String(x.circle_id) === String(r.circle_id); })[0] || {}).circle_name || "";
    return {
      sub: [dayDe(r.day), cname, (r.title || "HYROX Double") + (partner ? " mit " + partner : ""), r.category].filter(Boolean).join(" · "),
      total: H.score(r).total,
      rows: H.plan(r).map(function (x) { return { label: x.label, value: x.value == null ? "–" : H.valueText(x), points: x.points }; })
    };
  }
  /* PDF: je Person eine A4-Seite quer (links letztes, rechts anstehendes Workout); Start einmal wählen oder offen lassen */
  function exportSheets(ids, key) {
    if (!global.GoCircleSheet) { GoDialog.alert("PDF-Modul fehlt (circle-sheet.js)."); return; }
    var nx = nextInfo(key);
    /* Event ohne Stationen (vor dem Stationen-Schritt angelegt): jetzt wählen und am Event speichern */
    var stJob = nx.stations ? Promise.resolve(nx.stations) : GoCircleSheet.pickStations("Stationen für dieses Event").then(function (k) {
      if (!k) return null;
      if (nx.eventId) {
        var note = String(nx.note || "zirkel:single").replace(/\|st=[^|]*/, "") + "|st=" + k.join(",");
        host.rest("events?id=eq." + encodeURIComponent(nx.eventId), { method: "PATCH", prefer: "return=minimal", body: { note: note } }).catch(function () {});
        (st.cw || []).forEach(function (r) { if (r.event_id === nx.eventId) r.note = note; });
      }
      return GoCircleSheet.labels(k);
    });
    var ffcJob = host.rest("go_ffc_sessions?account_id=in.(" + ids.map(encodeURIComponent).join(",") + ")&day=lt." + nx.day + "&select=account_id,day,points,rounds,work_sec,lines&order=day.desc&limit=2000")
      .catch(function () { return host.rest("go_ffc_sessions?account_id=in.(" + ids.map(encodeURIComponent).join(",") + ")&day=lt." + nx.day + "&select=account_id,day,points,rounds,work_sec&order=day.desc&limit=2000"); })
      .catch(function () { return []; });
    var ffcRows = [];
    stJob.then(function (sts) {
      if (!sts) return null;
      nx.stations = sts;
      nx.rounds = sts.length;
      return ffcJob.then(function (rows) {
        ffcRows = rows || [];
        return GoDialog.choose("Wo ist Start?", sts.map(function (x, i) { return { label: x, value: String(i) }; }).concat([{ label: "Offen lassen (zum Eintragen)", value: "open" }]), { cancel: "Abbrechen" });
      });
    }).then(function (v) {
      if (!v) return;
      var start = v === "open" ? null : Number(v);
      var pages = ids.map(function (id) {
        var a = (st.accounts || []).filter(function (q) { return String(q.account_id) === String(id); })[0] || {};
        return { name: a.name || "", partner: "", last: lastInfo(id, nx.day, nx.circle, ffcRows), next: Object.assign({}, nx, { start: start }) };
      });
      var file = "gogogo-" + nx.day + "-" + String(((st.cw || []).filter(function (r) { return String(r.circle_id || "") === nx.circle; })[0] || {}).circle_name || "circle").replace(/[^A-Za-z0-9]+/g, "-") + (ids.length === 1 ? "-" + String(pages[0].name).split(" ")[0] : "") + ".pdf";
      return GoCircleSheet.pdf(pages, { format: "a4", file: file });
    }).catch(function (e) { GoDialog.alert("PDF ging nicht: " + String((e && e.message) || e)); });
  }
  function hxdOf(id) {
    return (st.hxd || []).filter(function (r) { return (r.account_ids || []).map(String).indexOf(String(id)) >= 0; });
  }
  function stampTxt(n) { return (Number(n) || 0) + "/12"; }
  /* Stempelkarte aktiv mit Stempeln, sonst inaktiv; dazu je Gruppe und Circle die verknüpfte Karte (inaktiv, angefragt oder Stempel) */
  function stampLine(x) {
    var out = [x.stamp ? "Stempelkarte " + stampTxt(x.stamp.stamps) : "Stempelkarte inaktiv"];
    var links = x.links || [];
    function linkFor(kind, ref) { return links.filter(function (l) { return l.kind === kind && String(l.ref) === String(ref); })[0]; }
    function one(kind, label, g) {
      var l = linkFor(kind, g.id);
      out.push("Stempelkarte " + label + " " + (g.name || "") + ": " + (!l ? "inaktiv" : l.status === "pending" ? "angefragt" : stampTxt(l.stamps)));
    }
    (x.groups || []).forEach(function (g) { one("group", "Gruppe", g); });
    (x.circles || []).forEach(function (g) { one("circle", "Circle", g); });
    /* verknüpfte Karten von Circles/Gruppen, in denen die Person nicht (mehr) ist */
    links.forEach(function (l) {
      var known = (l.kind === "group" ? x.groups : x.circles || []).some(function (g) { return String(g.id) === String(l.ref); });
      if (l.kind === "coach") {
        /* Coach-Karte (go_stamp_links kind coach, Name „Coach Stefan“): nicht als Circle beschriften */
        out.push("Stempelkarte bei " + (l.name || "Coach") + ": " + (l.status === "pending" ? "angefragt" : stampTxt(l.stamps)));
        return;
      }
      if (!known) out.push("Stempelkarte " + (l.kind === "group" ? "Gruppe " : "Circle ") + (l.name || "") + ": " + (l.status === "pending" ? "angefragt" : stampTxt(l.stamps)));
    });
    return out;
  }
  function doubleLine(x, nameOf) {
    var d = (x.doubles || []).map(function (e) {
      var who = e.partner_id ? nameOf(e.partner_id) : "";
      if (!who && e.partner_name) { try { who = decodeURIComponent(e.partner_name); } catch (err) { who = e.partner_name; } }
      return (who || "Partner") + " " + shortDay(e.at);
    });
    return "Double: " + (d.length ? d.join(", ") : "–");
  }
  function loadLinks() {
    st.links = {};
    host.rest("rpc/go_admin_user_links", { method: "POST", body: {} })
      .then(function (r) { if (st) { st.links = r || {}; if (st.tab === "coaches") paint(); } })
      .catch(function () {});
  }
  function isCoachAcc(a) {
    var ci = coachInfo(a.account_id);
    return !!(a.is_trainer || ci.coach_self_at || ci.coach_verified_at);
  }
  function aboutOf(ci) {
    var v = ci.about_me;
    if (typeof v === "string") { try { v = JSON.parse(v); } catch (e) { v = {}; } }
    return v && typeof v === "object" ? v : {};
  }
  /* Pille rechts: Nutzer (leer) · Coach (schwarz: als Coach angemeldet, auch per „Ich als Coach“) · Zertifikat (blau: zertifizierter Coach) */
  /* 1 Gruppe ↔ 5 Gruppen (go-group-limit.sql) */
  function setMaxGroups(btn) {
    var id = btn.getAttribute("data-ga-mg");
    var ci = coachInfo(id);
    var next = Number(ci.max_groups) >= 5 ? 1 : 5;
    btn.disabled = true;
    host.rest("rpc/go_admin_set_max_groups", { method: "POST", body: { p_account: id, p_n: next } })
      .then(function () {
        if (st && st.coachInfo && st.coachInfo[String(id)]) st.coachInfo[String(id)].max_groups = next;
        paint();
        if (host.toast) host.toast(next === 5 ? "Darf jetzt bis zu 5 Gruppen gründen" : "Darf 1 Gruppe gründen");
      })
      .catch(function () { btn.disabled = false; GoDialog.alert("Ging nicht. Ist go-group-limit.sql in Supabase ausgeführt?"); });
  }
  function rolePill(a) {
    var id = String(a.account_id);
    var ci = coachInfo(id);
    /* Rolle (Coach/Nutzer) oben, darunter Inhaber bzw. Admin als eigene Pille: Admin geht auch ohne Coach */
    var base;
    if (ci.coach_verified_at) base = '<button type="button" class="ga-pill is-blue" data-ga-role="' + esc(id) + '">Zertifikat</button>';
    else if (isCoachAcc(a)) base = '<button type="button" class="ga-pill is-fill" data-ga-role="' + esc(id) + '">Coach</button>';
    else if (coachRequested(id)) base = '<button type="button" class="ga-pill is-fill" data-ga-req="' + esc(id) + '">Coach</button>';
    else base = '<button type="button" class="ga-pill" data-ga-user="' + esc(id) + '">' + (ci.paused_at ? "Pausiert" : "Nutzer") + "</button>";
    var adm = id === OWNER_ID ? '<button type="button" class="ga-pill is-owner" data-ga-admin="' + esc(id) + '">Inhaber</button>'
      : ci.is_admin ? '<button type="button" class="ga-pill is-admin" data-ga-admin="' + esc(id) + '">Admin</button>' : "";
    return adm ? '<span class="ga-rolestack">' + base + adm + "</span>" : base;
  }
  /* Rolle und Admin getrennt für das Pillen-Raster der Nutzerliste */
  function roleParts(a) {
    var html = rolePill(a);
    var m = html.match(/^<span class="ga-rolestack">([\s\S]*?<\/button>)([\s\S]*)<\/span>$/);
    return m ? { base: m[1], adm: m[2] } : { base: html, adm: "" };
  }
  /* Nutzer-Filter: je Merkmal ein Dropdown (alle, Werte, ohne) */
  var UF = [["role", "Rolle"], ["login", "Login"], ["member", "Stempelkarte"], ["goal", "Ziel"], ["coach", "Coach"], ["place", "Ort"], ["plan", "Wochenplan"], ["circle", "Circle"], ["group", "Gruppe"], ["day", "Workout"]];
  /* feste Werte statt aus den Daten gesammelt; „Aktiv“: gogogo = Stempelkarte aktiv, Circle = aktive Circle-Karte */
  var UF_FIXED = {
    role: ["Inhaber", "Admin", "Zertifiziert", "Coach", "Nutzer"],
    /* gogogo = selbst mit Vorname und Login-Code angemeldet, Circle = in der App mit FFC (E-Mail und Passwort) eingeloggt (go-login-stand.sql) */
    login: ["gogogo, ohne Circle", "kein gogogo, nur Circle", "beides", "keins"],
    member: ["gogogo, ohne Circle", "kein gogogo, nur Circle", "beides aktiv", "keins aktiv"]
  };
  function roleOf(a) {
    var ci = coachInfo(String(a.account_id));
    if (String(a.account_id) === OWNER_ID) return "Inhaber";
    if (ci.is_admin) return "Admin";
    if (ci.coach_verified_at) return "Zertifiziert";
    return isCoachAcc(a) || coachRequested(String(a.account_id)) ? "Coach" : "Nutzer";
  }
  function loginOf(a) {
    var ci = coachInfo(String(a.account_id));
    var go = !!ci.seen_at, circ = !!ci.ffc_seen_at;
    return go && circ ? "beides" : go ? "gogogo, ohne Circle" : circ ? "kein gogogo, nur Circle" : "keins";
  }
  function memberOf(x) {
    var go = !!(x && x.stamp);
    var circ = ((x && x.links) || []).some(function (l) { return l.kind === "circle" && l.status !== "pending"; });
    return go && circ ? "beides aktiv" : go ? "gogogo, ohne Circle" : circ ? "kein gogogo, nur Circle" : "keins aktiv";
  }
  var NONE = "\u2205";
  function berlinDay(at) {
    try { return new Date(at).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" }); } catch (e) { return String(at || "").slice(0, 10); }
  }
  function dayDe(iso) {
    var p = String(iso).split("-");
    return p.length === 3 ? p[2] + "." + p[1] + "." + p[0] : iso;
  }
  function facets(a) {
    var id = String(a.account_id);
    var ci = coachInfo(id);
    var x = extrasOf(id) || {};
    var ln = (st.links && st.links[id]) || {};
    var hit = ci.trainer_id ? (st.accounts || []).filter(function (q) { return String(q.account_id) === String(ci.trainer_id); })[0] : null;
    var days = {};
    hxdOf(id).forEach(function (r) { days[r.day + "|" + (r.circle_id || "")] = 1; });
    cwOf(id).forEach(function (r) { days[r.day + "|" + (r.circle_id || "")] = 1; });
    (x.doubles || []).forEach(function (d) {
      if (!d.at) return;
      var dd = berlinDay(d.at);
      if (!Object.keys(days).some(function (k) { return k.indexOf(dd + "|") === 0; })) days[dd + "|"] = 1;
    });
    return {
      role: [roleOf(a)],
      login: [loginOf(a)],
      member: [memberOf(x)],
      goal: goalText(id) ? goalText(id).split(" · ") : [],
      coach: ci.trainer_id ? [hit ? String(hit.name || "Coach").split(" ")[0] : "Coach"] : [],
      place: placeList(ci.workout_places),
      plan: x.plan && x.plan.title ? [x.plan.title] : [],
      circle: ln.circles || [],
      group: ln.groups || [],
      day: Object.keys(days)
    };
  }
  function ufValues(key) {
    if (UF_FIXED[key]) return [""].concat(UF_FIXED[key]);
    var seen = {};
    (st.accounts || []).forEach(function (a) { facets(a)[key].forEach(function (v) { seen[v] = 1; }); });
    var vals = Object.keys(seen);
    if (key === "day") vals.sort().reverse(); else vals.sort(function (p, q) { return p.localeCompare(q, "de"); });
    return [""].concat(vals, [NONE]);
  }
  function ufLabel(key, label, v) {
    if (!v) return label + ": alle";
    if (v === NONE) return label + ": ohne";
    if (key === "day") {
      var cidv = v.split("|")[1];
      var cname = cidv ? (((st.cw || []).filter(function (r) { return String(r.circle_id) === cidv; })[0] || {}).circle_name || "Circle") : "Double";
      var lab = (st.cwLabels && st.cwLabels[v]) || dayDe(v.split("|")[0]) + " · " + cname;
      return lab + (v.split("|")[0] >= todayBerlin() ? " · geplant" : "");
    }
    return v;
  }
  function ufMatch(a) {
    var f = ufLoad();
    var fx = null;
    return UF.every(function (u) {
      var v = f[u[0]];
      if (!v) return true;
      fx = fx || facets(a);
      var have = fx[u[0]];
      return v === NONE ? !have.length : have.indexOf(v) >= 0;
    });
  }
  function ufBar(n, total) {
    var f = ufLoad();
    var on = UF.some(function (u) { return f[u[0]]; });
    return '<div class="ga-filters is-u">' + UF.map(function (u) {
      return '<select data-ga-uf="' + u[0] + '" aria-label="' + u[1] + '"' + (f[u[0]] ? ' class="is-on"' : "") + ">" + ufValues(u[0]).map(function (v) {
        return '<option value="' + esc(v) + '"' + ((f[u[0]] || "") === v ? " selected" : "") + ">" + esc(ufLabel(u[0], u[1], v)) + "</option>";
      }).join("") + "</select>";
    }).join("") + "</div>" +
      '<p class="ga-ucount">' + n + " von " + total + " Nutzern" + (on ? ' · <button type="button" class="ga-link" data-ga-uf="reset">Filter zurücksetzen</button>' : "") +
      (f.day && f.day !== NONE && f.day.split("|")[0] >= todayBerlin() && n ? ' · <button type="button" class="ga-link" data-ga-pdfall="1">PDF für alle (' + n + ")</button>" : "") + "</p>";
  }
  /* Nutzer sortieren wie in Notion: mehrere Sortierungen untereinander, erste gewinnt; gemerkt pro Gerät */
  var US = [
    ["name", "Name", "text"], ["nick", "Nickname", "text"], ["role", "Rolle", "rank"], ["created", "Angelegt", "date"],
    ["seen", "Login gogogo", "date"], ["ffc", "Login Circle", "date"], ["coach", "Coach", "text"], ["goal", "Ziel", "text"],
    ["place", "Ort", "text"], ["plan", "Wochenplan", "text"], ["group", "Gruppe", "text"], ["circle", "Circle", "text"], ["id", "ID", "num"]
  ];
  var US_DEFAULT = [{ k: "role", d: "asc" }, { k: "name", d: "asc" }];
  var ROLE_RANK = { Inhaber: 0, Admin: 1, "Zertifiziert": 2, Coach: 3, Nutzer: 4 };
  function usGet() {
    if (st.us) return st.us;
    try { var v = JSON.parse(localStorage.getItem(prefKey("sort")) || "null"); if (Array.isArray(v)) return (st.us = v); } catch (e) {}
    return (st.us = US_DEFAULT.map(function (x) { return { k: x.k, d: x.d }; }));
  }
  function usSave() { try { localStorage.setItem(prefKey("sort"), JSON.stringify(st.us || [])); } catch (e) {} }
  /* Sortierung und Filter je eingeloggtem Konto (auf diesem Gerät) */
  function prefKey(kind) { return "ga_user_" + kind + "_" + (me() || "anon"); }
  function ufLoad() {
    if (st.uf) return st.uf;
    try { var v = JSON.parse(localStorage.getItem(prefKey("filter")) || "null"); if (v && typeof v === "object") return (st.uf = v); } catch (e) {}
    return (st.uf = {});
  }
  function ufSave() { try { localStorage.setItem(prefKey("filter"), JSON.stringify(st.uf || {})); } catch (e) {} }
  function usVal(a, k) {
    var id = String(a.account_id), ci = coachInfo(id), f;
    if (k === "name") return String(a.name || "");
    if (k === "nick") return String(ci.nickname || "");
    if (k === "role") return ROLE_RANK[roleOf(a)];
    if (k === "created") return String(ci.created_at || "");
    if (k === "seen") return String(ci.seen_at || "");
    if (k === "ffc") return String(ci.ffc_seen_at || "");
    if (k === "id") { var n = parseInt(String(ci.serial_number || "").replace(/\D/g, ""), 10); return isNaN(n) ? null : n; }
    f = facets(a)[k];
    return f && f.length ? f.join(", ") : "";
  }
  function usCompare(x, y) {
    var list = usGet();
    for (var i = 0; i < list.length; i++) {
      var k = list[i].k, dir = list[i].d === "desc" ? -1 : 1;
      var a = usVal(x, k), b = usVal(y, k);
      var ea = a === "" || a == null, eb = b === "" || b == null;
      if (ea || eb) { if (ea !== eb) return ea ? 1 : -1; continue; } /* leere Werte immer unten */
      var c = typeof a === "number" ? a - b : String(a).localeCompare(String(b), "de", { numeric: true });
      if (c) return c * dir;
    }
    return 0;
  }
  function usDirs(k) {
    var t = (US.filter(function (u) { return u[0] === k; })[0] || [])[2];
    if (t === "date") return [["asc", "alt → neu"], ["desc", "neu → alt"]];
    if (t === "num" || t === "rank") return [["asc", "aufsteigend"], ["desc", "absteigend"]];
    return [["asc", "A → Z"], ["desc", "Z → A"]];
  }
  function usBar() {
    var list = usGet();
    var btn = '<button type="button" class="ga-usbtn' + (st.usOpen ? " is-open" : "") + '" data-ga-us="toggle">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16M3.5 16.5 7 20l3.5-3.5M17 20V4M13.5 7.5 17 4l3.5 3.5"/></svg>' +
      "Sortieren nach" + (list.length ? " · " + list.length : "") + "</button>";
    if (!st.usOpen) return '<div class="ga-us">' + btn + "</div>";
    return '<div class="ga-us">' + btn + '<div class="ga-uspanel">' +
      list.map(function (r, i) {
        return '<div class="ga-usrow"><span class="ga-usno">' + (i + 1) + "</span>" +
          '<select data-ga-usk="' + i + '" aria-label="Feld">' + US.map(function (u) {
            return '<option value="' + u[0] + '"' + (u[0] === r.k ? " selected" : "") + ">" + u[1] + "</option>";
          }).join("") + "</select>" +
          '<select data-ga-usd="' + i + '" aria-label="Richtung">' + usDirs(r.k).map(function (d) {
            return '<option value="' + d[0] + '"' + (d[0] === r.d ? " selected" : "") + ">" + d[1] + "</option>";
          }).join("") + "</select>" +
          (i ? '<button type="button" class="ga-usx" data-ga-us="up" data-i="' + i + '" aria-label="nach oben">↑</button>' : '<span class="ga-usx"></span>') +
          '<button type="button" class="ga-usx" data-ga-us="del" data-i="' + i + '" aria-label="Sortierung entfernen">×</button></div>';
      }).join("") +
      '<button type="button" class="ga-link" data-ga-us="add">+ Sortierung hinzufügen</button>' +
      (list.length ? ' · <button type="button" class="ga-link" data-ga-us="clear">Sortierung löschen</button>' : "") +
      "</div></div>";
  }
  function onUserSort(t) {
    var act = t.getAttribute("data-ga-us"), i = parseInt(t.getAttribute("data-i"), 10);
    var list = usGet();
    if (act === "toggle") st.usOpen = !st.usOpen;
    else if (act === "add") {
      var used = list.map(function (r) { return r.k; });
      var next = US.filter(function (u) { return used.indexOf(u[0]) === -1; })[0];
      if (next) list.push({ k: next[0], d: "asc" });
    } else if (act === "del") list.splice(i, 1);
    else if (act === "up" && i > 0) { var tmp = list[i - 1]; list[i - 1] = list[i]; list[i] = tmp; }
    else if (act === "clear") list.length = 0;
    usSave();
    paint();
  }
  function paintCoaches() {
    if (!st.coachInfo) loadCoachInfo();
    if (!st.links) loadLinks();
    if (!st.extras) loadExtras();
    if (!st.hxd) loadHxd();
    if (!st.cw) loadCw();
    if (!st.goals) loadGoals();
    var accs = (st.accounts || []).filter(function (a) { return !a.deleted_at; }).sort(function (x, y) {
      return usCompare(x, y) || String(x.name || "").localeCompare(String(y.name || ""), "de");
    });
    var nameOf = function (aid) {
      var hit = (st.accounts || []).filter(function (x) { return String(x.account_id) === String(aid); })[0];
      return hit ? String(hit.name || "").split(" ")[0] : "";
    };
    function parts(list) {
      return list.filter(Boolean).map(function (h, i) { return i ? '<span class="ga-sep"></span>' + h : h; }).join("");
    }
    var total = accs.length;
    accs = accs.filter(function (a) { return qMatch("coaches", a.account_id, a.name) && ufMatch(a); });
    return '<div class="ga-tk__top"><button type="button" class="ga-btn5 is-dark" data-ga-new="1">Neu</button></div>' +
      '<p class="cp-hint">Profilbild: alles zur Person. Pille rechts: Rolle ändern, pausieren oder löschen. Circle: Aufzeichnungen. QR: Login-Karte.</p>' + searchBar("coaches") + usBar() + ufBar(accs.length, total) +
      accs.map(function (a) {
        var id = String(a.account_id);
        var ci = coachInfo(id);
        var ab = aboutOf(ci);
        var ln = (st.links && st.links[id]) || {};
        var nick = ci.nickname ? '<span class="ga-nick">@' + esc(String(ci.nickname).replace(/^@/, "")) + "</span>" : "";
        var first = esc(String(a.name || "?").split(" ")[0]);
        var r1 = parts(["<b>" + first + "</b>" + (ci.coach_verified_at ? '<span class="ga-vc"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M13.1 6.6A4.6 4.6 0 1 0 13.1 13.4" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg></span>' : ""), nick, ci.serial_number ? "ID " + esc(ci.serial_number) : "", ci.paused_at ? "pausiert" : ""]);
        var phone = ci.whatsapp_phone || (/\d{5,}/.test(String(ci.phone || "")) ? ci.phone : "");
        var r2 = parts([ci.invite_code ? "Code " + esc(ci.invite_code) : "", esc(ab.email || ""), esc(phone || "")]);
        var goal = goalText(id);
        var x = extrasOf(id);
        var plan = x ? (x.plan && x.plan.title ? x.plan.title : "wählen") : "";
        var r3 = parts([
          '<button type="button" class="ga-link" data-ga-goal="' + esc(id) + '">' + esc(goal || "Ziel hinzufügen") + "</button>",
          ci.trainer_id ? "Coach: " + esc(nameOf(ci.trainer_id) || "ja") : "",
          x ? 'Wochenplan: <button type="button" class="ga-link" data-ga-plan="' + esc(id) + '">' + esc(plan) + "</button>" : "",
          (ln.groups || []).length ? "Gruppe: " + esc(ln.groups.join(", ")) : "Gruppe: –",
          "Circle: " + ((ln.circles || []).length ? esc(ln.circles.join(", ")) : "–")
        ]);
        var nRec = hxdOf(id).length + cwOf(id).length;
        var lg = coachInfo(id);
        var loginTxt = "Login gogogo " + (lg.seen_at ? dayDe(berlinDay(lg.seen_at)) : "–") + " · Circle " + (lg.ffc_seen_at ? dayDe(berlinDay(lg.ffc_seen_at)) : "–");
        var r5 = x ? parts([esc(loginTxt)].concat(stampLine(x).map(esc)).concat([esc(doubleLine(x, function (aid) {
          var hit = (st.accounts || []).filter(function (q) { return String(q.account_id) === String(aid); })[0];
          return hit ? String(hit.name || "").split(" ")[0] : "";
        }))])) : "";
        var pl = placeList(ci.workout_places);
        var r4 = '<button type="button" class="ga-link" data-ga-places="' + esc(id) + '">' + esc(pl.length ? pl.join(" · ") : "Ort hinzufügen") + "</button>";
        var photo = ci.photo_url || a.photo_url;
        var rect = photo ? '<img class="ga-rect" src="' + esc(photo) + '" alt="" />' : '<span class="ga-rect">' + esc(String(a.name || "?").slice(0, 1)) + "</span>";
        return '<div class="ga-item is-top' + (ci.paused_at ? " ga-paused" : "") + '"><button type="button" class="ga-rectbtn" data-ga-info="' + esc(id) + '" aria-label="Infos zu ' + esc(a.name || "") + '">' + rect + "</button>" +
          '<div class="ga-copy ga-rows"><div class="ga-r1">' + r1 + "</div>" +
          (r2 ? "<div>" + r2 + "</div>" : "") + "<div>" + r3 + "</div><div>" + r4 + "</div>" + (r5 ? "<div>" + r5 + "</div>" : "") + "</div>" +
          (function () {
            /* festes Raster, gleich für alle Zeilen: oben Circle · Rolle · QR-Code, unten Gruppen · Admin/Inhaber (leere Felder bleiben frei) */
            var rp = roleParts(a);
            return '<span class="ga-pillgrid">' +
              (nRec ? '<button type="button" class="ga-pill" data-ga-rec="' + esc(id) + '" aria-label="Circle-Aufzeichnungen">Circle</button>' : "<span></span>") +
              rp.base +
              '<button type="button" class="ga-pill" data-ga-qr="' + esc(id) + '">QR-Code</button>' +
              /* wie viele Gruppen die Person gründen darf (go-group-limit.sql), Tipp wechselt 1 ↔ 5 */
              '<button type="button" class="ga-pill' + (Number(ci.max_groups) >= 5 ? " is-fill" : "") + '" data-ga-mg="' + esc(id) + '">' + (Number(ci.max_groups) >= 5 ? "5 Gruppen" : "1 Gruppe") + "</button>" +
              (rp.adm || "<span></span>") +
              /* Nutzungs-Logs (go-usage.sql) */
              '<button type="button" class="ga-pill" data-ga-log="' + esc(id) + '">Logs</button></span>';
          })() + "</div>";
      }).join("") + paintTrash();
  }
  /* Papierkorb (go-nutzer-papierkorb.sql): gelöschte Konten bleiben gespeichert, nur für Admins sichtbar */
  function paintTrash() {
    var trash = (st.accounts || []).filter(function (a) { return a.deleted_at; })
      .sort(function (x, y) { return String(y.deleted_at).localeCompare(String(x.deleted_at)); });
    if (!trash.length) return "";
    var btn = '<button type="button" class="ga-usbtn' + (st.trashOpen ? " is-open" : "") + '" data-ga-trash="toggle">Papierkorb · ' + trash.length + "</button>";
    if (!st.trashOpen) return '<div class="ga-trash">' + btn + "</div>";
    return '<div class="ga-trash">' + btn +
      '<p class="cp-hint">Konto und Daten bleiben gespeichert, sind aber für alle außer Admins unsichtbar (kein Login, nicht im Feed).</p>' +
      trash.map(function (a) {
        var id = String(a.account_id);
        return '<div class="ga-item"><span class="ga-rect">' + esc(String(a.name || "?").slice(0, 1)) + "</span>" +
          '<div class="ga-copy"><b>' + esc(a.name || "?") + '</b><p>Gelöscht am ' + esc(tkWhen(a.deleted_at)) + "</p></div>" +
          '<span class="ga-pills"><button type="button" class="ga-pill" data-ga-trash="restore" data-id="' + esc(id) + '">Wiederherstellen</button>' +
          '<button type="button" class="ga-pill ga-del" data-ga-trash="final" data-id="' + esc(id) + '">Endgültig löschen</button></span></div>';
      }).join("") + "</div>";
  }
  function onTrash(t) {
    var act = t.getAttribute("data-ga-trash"), id = t.getAttribute("data-id");
    if (act === "toggle") { st.trashOpen = !st.trashOpen; paint(); return; }
    var a = (st.accounts || []).filter(function (x) { return String(x.account_id) === String(id); })[0] || {};
    if (act === "restore") {
      host.rest("rpc/go_admin_trash_account", { method: "POST", body: { p_account: id, p_on: false } })
        .then(function () { a.deleted_at = null; paint(); if (host.toast) host.toast((a.name || "Konto") + " wiederhergestellt"); })
        .catch(function () { GoDialog.alert("Wiederherstellen braucht go-nutzer-papierkorb.sql in Supabase."); });
      return;
    }
    if (act === "final") {
      var fake = document.createElement("button");
      fake.setAttribute("data-ga-del", id);
      fake.setAttribute("data-final", "1");
      deleteAccount(fake);
    }
  }
  /* Circle-Aufzeichnungen eines Nutzers im Design der App (Datumsrad, Punkte, Runden); Stift = Werte nachpflegen */
  function openRec(id, pick, editing) {
    var rows = global.GoHyroxDoubles ? hxdOf(id) : [];
    var fut = cwFuture(id);
    if (!rows.length && !fut.length) return;
    var H = global.GoHyroxDoubles;
    var a = (st.accounts || []).filter(function (q) { return String(q.account_id) === String(id); })[0] || {};
    var idx = 0;
    rows.forEach(function (r, i) { if (String(r.id) === String(pick)) idx = i; });
    function labelOf(r) {
      var names = String(r.team || "").split(/\s*&\s*/);
      var me = (r.account_ids || []).map(String).indexOf(String(id));
      var partner = names[me === 0 ? 1 : 0] || "";
      return dayDe(r.day) + " · " + (r.title || "HYROX Double") + (partner ? " mit " + partner : "");
    }
    var box = document.createElement("div");
    box.className = "ga-info ga-rec";
    box.innerHTML = '<div class="ga-info__card go-slide__ffc-plain" role="dialog" aria-modal="true"><p class="ga-info__name" style="text-align:center">' + esc(String(a.name || "").split(" ")[0]) + "</p>" +
      (rows.length ? '<div class="go-rec-wheel"><div class="go-rec-wheel__mark"></div><div class="go-rec-wheel__col">' + rows.map(function (r, i) {
        return '<button type="button" class="go-rec-wheel__item' + (i === idx ? " is-on" : "") + '" data-idx="' + i + '">' + esc(labelOf(r)) + "</button>";
      }).join("") + '</div></div><div class="go-rec-detail"></div>' : '<p class="cp-hint" style="text-align:center">Noch keine Aufzeichnung.</p>') +
      (fut.length ? '<p class="ga-h3">Anstehend</p>' + fut.map(function (r) {
        return '<div class="ga-rec__next"><span>' + esc(shortDay(r.starts_at)) + ", " + esc(new Date(r.starts_at).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" })) + "</span><span>" + esc(r.circle_name || "") + " · " + (r.mode === "double" ? "Double" : "Single") + "</span></div>";
      }).join("") : "") +
      '<div class="ga-info__btns">' + (fut.length ? '<button type="button" class="is-dark" data-rec-pdf="1">PDF exportieren</button>' : "") +
      '<button type="button" class="is-quiet" data-gi-close="1">Schließen</button></div></div>';
    document.body.appendChild(box);
    var col = box.querySelector(".go-rec-wheel__col");
    var detail = box.querySelector(".go-rec-detail");
    var pen = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4l10.5-10.5a2.8 2.8 0 0 0-4-4L4 16v4z"/></svg>';
    function show(i) {
      idx = i;
      var cur = rows[i];
      Array.prototype.forEach.call(col.children, function (el, k) { el.classList.toggle("is-on", k === i); });
      var pl = H.plan(cur);
      var sc = H.score(cur);
      var work = Number(cur.work_sec) || 360;
      detail.innerHTML = '<div class="go-rec-detail__head"><span>' + esc(labelOf(cur)) + '</span><button type="button" class="go-rec-detail__pen' + (editing ? " is-on" : "") + '" data-rec-pen="1" aria-label="' + (editing ? "Bearbeiten beenden" : "Werte bearbeiten") + '">' + pen + "</button></div>" +
        '<div class="go-rec-detail__pts">' + esc(sc.total.toLocaleString("de-DE")) + " Punkte</div>" +
        '<div class="go-rec-detail__meta">' + Math.floor(work / 60) + ":" + String(work % 60).padStart(2, "0") + " Workout ohne Laufen · " + pl.length + " Runden · " + esc(cur.category) + "</div>" +
        pl.map(function (s, k) {
          var txt = esc(H.valueText(s) + (s.points != null ? " · " + s.points + " P" : ""));
          return '<div class="go-rec-round"><div class="go-rec-round__head">Runde ' + (k + 1) + '</div><div class="go-rec-detail__row"><span>' + esc(s.label) + "</span>" +
            (editing ? '<button type="button" class="go-rec-detail__edit' + (s.value == null ? " is-empty" : "") + '" data-rec-edit="' + esc(s.key) + '">' + txt + "</button>" : "<span>" + txt + "</span>") + "</div></div>";
        }).join("") +
        (editing && !H.EVENTS[cur.day] ? '<button type="button" class="go-rec-detail__story" data-rec-add="1">Station nachtragen</button>' : "");
    }
    function center(smooth) {
      var el = col.children[idx];
      if (!el) return;
      var top = Math.max(0, el.offsetTop - (col.clientHeight - el.offsetHeight) / 2);
      if (smooth && col.scrollTo) col.scrollTo({ top: top, behavior: "smooth" }); else col.scrollTop = top;
    }
    if (rows.length) {
      show(idx);
      requestAnimationFrame(function () { center(false); });
    }
    if (col) col.addEventListener("scroll", function () {
      var mid = col.scrollTop + col.clientHeight / 2, best = idx, dist = Infinity;
      Array.prototype.forEach.call(col.children, function (el, k) {
        var d = Math.abs(el.offsetTop + el.offsetHeight / 2 - mid);
        if (d < dist) { dist = d; best = k; }
      });
      if (best !== idx) show(best);
    }, { passive: true });
    function close() { box.remove(); }
    function save(results) {
      var cur = rows[idx];
      return host.rest("go_hyrox_doubles?id=eq." + encodeURIComponent(cur.id), { method: "PATCH", prefer: "return=minimal", body: { results: results } })
        .then(function () { cur.results = results; show(idx); paint(); if (host.toast) host.toast("Gespeichert"); })
        .catch(function () { GoDialog.alert("Speichern ging nicht (go-hyrox-doubles.sql ausgeführt?)"); });
    }
    /* Runden-Stationen (Farmers 25 m, Lunges 4,5 m): Eingabe in Runden, gespeichert wird das Ergebnis in Metern */
    function ask(key) {
      var cur = rows[idx];
      var ref = H.REFS[key];
      var have = (cur.results || {})[key];
      var q = ref.per ? ref.label + ": Runden (je " + String(ref.per).replace(".", ",") + " m)" : ref.label + " in " + ref.unit;
      var start = have == null ? "" : String(ref.per ? Math.round(have / ref.per * 10) / 10 : have).replace(".", ",");
      return GoDialog.prompt(q, start, { ok: "Speichern" }).then(function (v) {
        if (v == null) return;
        var res = Object.assign({}, cur.results || {});
        v = String(v).replace(",", ".").trim();
        if (v === "") delete res[key];
        else if (!(Number(v) >= 0)) { GoDialog.alert("Bitte eine Zahl eingeben."); return; }
        else res[key] = ref.per ? Math.round(Number(v) * ref.per * 10) / 10 : Number(v);
        return save(res);
      });
    }
    box.addEventListener("click", function (e) {
      if (e.target === box || e.target.closest("[data-gi-close]")) { close(); return; }
      if (e.target.closest("[data-rec-pdf]")) {
        var pickEv = fut.length === 1 ? Promise.resolve(fut[0].day + "|" + (fut[0].circle_id || "")) :
          GoDialog.choose("Welches Workout?", fut.map(function (r) { return { label: shortDay(r.starts_at) + " · " + (r.circle_name || ""), value: r.day + "|" + (r.circle_id || "") }; }), { cancel: "Abbrechen" });
        pickEv.then(function (k) { if (k) exportSheets([id], k); });
        return;
      }
      var it = e.target.closest(".go-rec-wheel__item");
      if (it) { show(Number(it.getAttribute("data-idx")) || 0); center(true); return; }
      if (e.target.closest("[data-rec-pen]")) { editing = !editing; show(idx); return; }
      var ed = e.target.closest("[data-rec-edit]");
      if (ed) { ask(ed.getAttribute("data-rec-edit")); return; }
      if (e.target.closest("[data-rec-add]")) {
        var have = rows[idx].results || {};
        var opts = Object.keys(H.REFS).filter(function (k) { return have[k] == null; })
          .map(function (k) { return { label: H.REFS[k].label, value: k }; });
        GoDialog.choose("Station nachtragen", opts, { cancel: "Abbrechen" }).then(function (k) { if (k) ask(k); });
      }
    });
  }
  /* Wochenplan setzen oder entfernen (z. B. wenn der Coach jemanden aus seinen Coachees genommen hat) */
  var WD = [[1, "Mo"], [2, "Di"], [3, "Mi"], [4, "Do"], [5, "Fr"], [6, "Sa"], [0, "So"]];
  var WK_DAYS = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  var WK_VIS = { privat: "privat", team: "Team", gruppe: "Gruppe", circle: "Circle", coach: "Coach", bubble: "Bubble" };
  function wkCss() {
    if (document.getElementById("ga-wk-css")) return;
    var c = document.createElement("style");
    c.id = "ga-wk-css";
    c.textContent =
      ".ga-wk{position:fixed;inset:0;z-index:10040;display:flex;flex-direction:column;overflow-y:auto;box-sizing:border-box;padding:calc(env(safe-area-inset-top,0px) + 12px) 20px calc(env(safe-area-inset-bottom,0px) + 40px);font-family:Inter,system-ui,sans-serif}" +
      /* so breit wie die anderen Admin-Listen (.cp-body: 20 px Rand, ab 900 px höchstens 1280 px mittig) */
      ".ga-wk > *{width:100%;box-sizing:border-box;flex:none}" +
      "@media (min-width:900px){.ga-wk > *{max-width:1280px;margin-left:auto;margin-right:auto}}" +
      ".ga-wk__bar{display:grid;grid-template-columns:40px minmax(0,1fr) 40px;align-items:center;gap:8px;margin:0 0 4px}" +
      ".ga-wk__bar h2{margin:0;text-align:center;font-size:20px;line-height:1.2;overflow-wrap:anywhere}" +
      ".ga-wk__sub{margin:0 0 14px;text-align:center;font-size:14px;opacity:.65}" +
      ".ga-wk .wr-days{max-height:none;overflow:visible}" +
      ".ga-wk .wr-mini-wheel{display:grid;place-items:center;height:36px;padding:0;overflow:hidden;font-variant-numeric:tabular-nums}" +
      ".ga-wk__btn{width:40px;height:40px;display:grid;place-items:center;border:1.5px solid currentColor;border-radius:50%;background:transparent;color:inherit;cursor:pointer;padding:0}" +
      ".ga-wk__q{display:block;width:100%;box-sizing:border-box;min-height:46px;margin:0 0 12px;padding:0 16px;border-radius:999px;border:1.5px solid rgba(42,33,24,.3);background:transparent;font:inherit;font-size:16px;color:inherit}" +
      ".ga-wk__list{display:flex;flex-direction:column}" +
      ".ga-wk__opt{display:block;width:100%;padding:14px 4px;border:0;border-bottom:1px solid rgba(42,33,24,.12);background:none;color:inherit;font:inherit;font-size:16px;text-align:left;cursor:pointer}" +
      ".ga-wk__opt.is-cur{font-weight:700}.ga-wk__opt.is-del{color:#C7413B}" +
      ".ga-wk__empty{margin:18px 0;text-align:center;opacity:.6}";
    document.head.appendChild(c);
  }
  function wkBg() {
    var r = (st && st.root) || document.querySelector(".ga-root");
    var bg = r ? getComputedStyle(r).backgroundColor : "";
    if (!bg || bg === "rgba(0, 0, 0, 0)" || bg === "transparent") bg = getComputedStyle(document.body).backgroundColor || "#F3EEE4";
    return bg;
  }
  /* Admin → Nutzer → Wochenplan: die nächsten 7 Tage wie „Tage bearbeiten“ beim Nutzer (nur Anzeige),
     oben der Name des Plans, Stift → Plan aus der Liste wählen (Suche) → Tage → speichern (go-admin-user-week.sql) */
  function userWeek(id) {
    wkCss();
    var a = (st.accounts || []).filter(function (q) { return String(q.account_id) === String(id); })[0] || {};
    var first = String(a.name || "Nutzer").split(" ")[0];
    var box = document.createElement("div");
    box.className = "ga-wk";
    box.style.background = wkBg();
    document.body.appendChild(box);
    var BACK = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.2 6.5 8.2 12l6 5.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    var rows = null, title = null;
    function cur() { var x = extrasOf(id) || {}; return x.plan || null; }
    function paintWeek() {
      var c = cur();
      var t = title !== null ? title : (c && c.title) || "";
      var html = '<div class="ga-wk__bar"><button type="button" class="ga-wk__btn" data-wk-close aria-label="Zurück">' + BACK + "</button>" +
        "<h2>" + esc(t || "Kein Wochenplan") + '</h2><button type="button" class="ga-wk__btn" data-wk-pen aria-label="Wochenplan ändern">' + PEN + "</button></div>" +
        '<p class="ga-wk__sub">' + esc(first) + " · Tage</p>";
      if (rows === null) { box.innerHTML = html + '<p class="ga-wk__empty">Lädt …</p>'; return; }
      var today = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
      var days = [];
      for (var i = 0; i < 7; i++) { var d0 = new Date(today + "T12:00:00"); d0.setDate(d0.getDate() + i); days.push(d0.toLocaleDateString("en-CA")); }
      var dayOf = function (ts) { return new Date(ts).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" }); };
      var timed = function (ts) { var d = new Date(ts); return !(d.getUTCHours() === 12 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0); };
      html += '<div class="wr-days wr-days--all">' + days.map(function (iso) {
        var dd = new Date(iso + "T12:00:00");
        var label = WK_DAYS[dd.getDay()] + " " + dd.getDate() + ".";
        /* wie beim Nutzer: Einheit aus dem Wochenplan, keine Alternativen, Reise oder Coaching-Termine */
        var list = rows.filter(function (e) {
          return dayOf(e.starts_at) === iso && e.item_type !== "support_session" && e.item_type !== "alternative" && e.item_type !== "hotel_workout";
        }).sort(function (x, y) { return (x.enrollment_id || x.course_id ? 0 : 1) - (y.enrollment_id || y.course_id ? 0 : 1); });
        var ev = list.filter(function (e) { return e.status !== "erledigt"; })[0];
        var done = !ev && list.filter(function (e) { return e.status === "erledigt"; })[0];
        if (!ev) {
          return '<div class="wr-dayrow is-empty' + (done ? " is-done" : "") + '"><div class="wr-dayrow__mid"><span class="wr-dayrow__title"><b>' + label + "</b> " +
            (done ? "✓ " + esc(done.title || "Training") : '<span class="wr-dayrow__free">frei</span>') + "</span></div><span></span></div>";
        }
        var tm = timed(ev.starts_at) ? new Date(ev.starts_at).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" }) : "–:–";
        return '<div class="wr-dayrow"><div class="wr-dayrow__mid"><span class="wr-dayrow__title wr-dayrow__title--place"><b>' + label + "</b>" +
          '<span class="wr-dt-name">' + esc(ev.title || "Training") + "</span>" +
          (ev.location ? '<span class="wr-dt-place">' + esc(ev.location) + "</span>" : "") + "</span>" +
          '<div class="wr-dayrow__ctl"><span class="wr-mini-wheel wr-cev-time">' + esc(tm) + "</span>" +
          '<span class="wr-dayrow__vis">' + esc(WK_VIS[ev.visibility] || ev.visibility || "Team") + "</span></div></div><span></span></div>";
      }).join("") + "</div>";
      box.innerHTML = html;
    }
    function load() {
      rows = null;
      paintWeek();
      return host.rest("rpc/go_admin_user_week", { method: "POST", body: { p_account: id } })
        .then(function (r) { rows = r || []; paintWeek(); })
        .catch(function () { rows = []; paintWeek(); box.insertAdjacentHTML("beforeend", '<p class="ga-wk__empty">Das braucht go-admin-user-week.sql in Supabase.</p>'); });
    }
    /* Plan wählen: ganze Liste, oben Suche (filtert beim Tippen) */
    function paintPick(courses) {
      var c = cur();
      box.innerHTML = '<div class="ga-wk__bar"><button type="button" class="ga-wk__btn" data-wk-back aria-label="Zurück">' + BACK + "</button>" +
        "<h2>Wochenplan für " + esc(first) + "</h2><span></span></div>" +
        '<input type="search" class="ga-wk__q" placeholder="Name des Wochenplans" autocomplete="off" enterkeyhint="search" aria-label="Wochenplan suchen" />' +
        '<div class="ga-wk__list"></div>';
      var q = box.querySelector(".ga-wk__q"), lst = box.querySelector(".ga-wk__list");
      function fill() {
        var term = String(q.value || "").trim().toLowerCase();
        var hit = courses.filter(function (x) { return !term || String(x.title || "").toLowerCase().indexOf(term) >= 0; });
        lst.innerHTML = hit.map(function (x) {
          var on = c && String(c.course_id) === String(x.id);
          return '<button type="button" class="ga-wk__opt' + (on ? " is-cur" : "") + '" data-wk-course="' + esc(x.id) + '">' + esc(x.title || "Plan") + (on ? " ✓" : "") + "</button>";
        }).join("") + (hit.length ? "" : '<p class="ga-wk__empty">Kein Wochenplan mit diesem Namen.</p>') +
          (c && !term ? '<button type="button" class="ga-wk__opt is-del" data-wk-course="none">Wochenplan entfernen</button>' : "");
      }
      q.addEventListener("input", fill);
      fill();
      try { q.focus(); } catch (eF) {}
      box._courses = courses;
    }
    function openPick() {
      box.innerHTML = '<p class="ga-wk__empty">Lädt …</p>';
      host.rest("courses?is_active=eq.true&sessions_per_week=gt.1&deleted_at=is.null&or=(private_for.is.null,private_for.eq." + encodeURIComponent(id) + ")&select=id,title&order=title.asc&limit=500")
        .catch(function () { return host.rest("courses?is_active=eq.true&sessions_per_week=gt.1&select=id,title&order=title.asc&limit=500"); })
        .then(function (r) {
          paintPick((r || []).filter(function (x) { return x && x.id && !/^zirkeltraining$/i.test(String(x.title || "")); }));
        })
        .catch(function () { paintWeek(); });
    }
    function choose(v) {
      var c = cur();
      if (v === "none") {
        return GoDialog.confirm("Wochenplan „" + c.title + "“ bei " + first + " entfernen? Künftige Plan-Termine fallen weg.", { ok: "Entfernen", cancel: "Abbrechen", row: true })
          .then(function (ok) { if (!ok) return; return savePlan(id, null, null).then(function () { title = ""; return load(); }); });
      }
      var course = (box._courses || []).filter(function (x) { return String(x.id) === String(v); })[0] || {};
      var days = (c && c.weekdays) || [];
      return GoDialog.pick("An welchen Tagen?", WD.map(function (d) { return { label: d[1], value: String(d[0]), checked: days.indexOf(d[0]) >= 0 }; }), { ok: "Speichern", cancel: "Abbrechen" })
        .then(function (picked) {
          if (!picked) return;
          if (!picked.length) { GoDialog.alert("Wähle mindestens einen Tag."); return; }
          return savePlan(id, v, picked.map(Number)).then(function () { title = course.title || ""; return load(); });
        });
    }
    box.addEventListener("click", function (e) {
      var t = e.target.closest && e.target.closest("[data-wk-close],[data-wk-back],[data-wk-pen],[data-wk-course]");
      if (!t) return;
      if (t.hasAttribute("data-wk-close")) { box.remove(); return; }
      if (t.hasAttribute("data-wk-back")) { paintWeek(); return; }
      if (t.hasAttribute("data-wk-pen")) { openPick(); return; }
      choose(t.getAttribute("data-wk-course"));
    });
    load();
  }
  function savePlan(id, course, days) {
    return host.rest("rpc/go_admin_set_plan", { method: "POST", body: { p_account: id, p_course: course, p_weekdays: days } })
      .then(function () { if (host.toast) host.toast(course ? "Wochenplan gesetzt" : "Wochenplan entfernt"); loadExtras(); })
      .catch(function () { GoDialog.alert("Das braucht go-admin-user-extras.sql in Supabase."); });
  }
  /* Nutzer-Pille: Löschen / Pausieren */
  /* Admin-Rechte (oberste Rolle), z. B. für GbR-Mitglieder; sich selbst nicht entziehen */
  function setAdmin(id, on) {
    var a = (st.accounts || []).filter(function (x) { return String(x.account_id) === String(id); })[0] || {};
    var name = a.name || "Diese Person";
    return GoDialog.confirm(on ? name + " zum Admin machen? Admins sehen und ändern alles hier im Admin." : name + " die Admin-Rechte entziehen?", { ok: on ? "Admin machen" : "Entziehen", cancel: "Abbrechen" })
      .then(function (yes) {
        if (!yes) return;
        return host.rest("rpc/go_admin_set_admin", { method: "POST", body: { p_account: id, p_on: on } }).then(function () {
          (st.coachInfo[String(id)] || (st.coachInfo[String(id)] = {})).is_admin = on;
          paint();
          if (host.toast) host.toast(on ? name + " ist jetzt Admin" : name + " ist kein Admin mehr");
        }).catch(function (e) {
          var m = String((e && e.message) || "");
          GoDialog.alert(/owner/.test(m) && !/only_owner/.test(m) ? "Inhaber: Die Admin-Rechte bleiben immer." : /only_owner/.test(m) ? "Admin-Rechte vergeben und entziehen kann nur Joscha." : /last_admin/.test(m) ? "Es muss mindestens ein Admin bleiben." : /self/.test(m) ? "Dir selbst kannst Du die Rechte nicht entziehen." : "Das braucht go-admin-tickets.sql in Supabase.");
        });
      });
  }
  /* Inhaber (go-admin-owner.sql): seine Rechte entzieht niemand; anderen entziehen darf nur er */
  var OWNER_ID = "2d3ab029-0a5f-4388-8da7-52501a87dc8c";
  function adminMenu(id) {
    var a = (st.accounts || []).filter(function (x) { return String(x.account_id) === String(id); })[0] || {};
    if (String(id) === OWNER_ID) { GoDialog.alert("Inhaber: Die Admin-Rechte bleiben immer."); return; }
    if (String(me()) !== OWNER_ID) { GoDialog.alert("Admin-Rechte vergeben und entziehen kann nur Joscha."); return; }
    GoDialog.choose(a.name || "Admin", [{ label: "Admin-Rechte entziehen", value: "off" }], { center: true, cancel: "Abbrechen" })
      .then(function (v) { if (v === "off") setAdmin(id, false); });
  }
  function userMenu(id) {
    var a = (st.accounts || []).filter(function (x) { return String(x.account_id) === String(id); })[0] || {};
    var ci = coachInfo(id);
    var name = a.name || "Diese Person";
    var items = [];
    if (id !== String(me()) && ADMIN_IDS.indexOf(id) === -1) items.push({ label: "Löschen", value: "del" });
    items.push({ label: ci.paused_at ? "Fortsetzen" : "Pausieren", value: "pause" });
    if (String(me()) === OWNER_ID) items.push({ label: "Zum Admin machen", value: "admin" });
    GoDialog.choose(name, items, { center: true, sub: ci.paused_at ? "Pausiert: keine WhatsApp-Erinnerung." : "", cancel: "Abbrechen" }).then(function (v) {
      if (v === "del") {
        var fake = document.createElement("button");
        fake.setAttribute("data-ga-del", id);
        deleteAccount(fake);
        return;
      }
      if (v === "admin") { setAdmin(id, true); return; }
      if (v !== "pause") return;
      var on = !ci.paused_at;
      host.rest("rpc/go_admin_pause_account", { method: "POST", body: { p_account: id, p_on: on } })
        .then(function () {
          (st.coachInfo[String(id)] || (st.coachInfo[String(id)] = {})).paused_at = on ? new Date().toISOString() : null;
          paint();
          if (host.toast) host.toast(on ? name + " pausiert" : name + " ist wieder aktiv");
        })
        .catch(function () { GoDialog.alert("Pausieren braucht go-admin-circles.sql in Supabase."); });
    });
  }
  /* Coach-Pille: Entziehen / Verifiziert (blaues c an oder aus) */
  function roleMenu(id) {
    var a = (st.accounts || []).filter(function (x) { return String(x.account_id) === String(id); })[0] || {};
    var ci = coachInfo(id);
    var name = a.name || "Coach";
    GoDialog.choose(name, [
      { label: "Coach-Rolle entziehen", value: "revoke" },
      { label: ci.coach_verified_at ? "Verifiziert ✓ (blaues c entfernen)" : "Verifizieren (blaues c)", value: ci.coach_verified_at ? "unverify" : "verify" }
    ].concat(String(me()) === OWNER_ID ? [{ label: "Zum Admin machen", value: "admin" }] : []), { center: true, cancel: "Abbrechen" }).then(function (mode) {
      if (!mode) return;
      if (mode === "admin") { setAdmin(id, true); return; }
      host.rest("rpc/go_admin_coach_role", { method: "POST", body: { p_account: id, p_mode: mode } })
        .then(function () {
          var c = st.coachInfo[String(id)] || (st.coachInfo[String(id)] = {});
          if (mode === "verify") { c.coach_verified_at = new Date().toISOString(); c.coach_self_at = c.coach_self_at || c.coach_verified_at; a.is_trainer = true; }
          if (mode === "unverify") c.coach_verified_at = null;
          if (mode === "revoke") { c.coach_verified_at = null; c.coach_self_at = null; a.is_trainer = false; }
          paint();
          if (host.toast) host.toast(mode === "verify" ? "Blaues c vergeben" : mode === "unverify" ? "Blaues c entfernt" : "Coach-Rolle entzogen");
        })
        .catch(function () { GoDialog.alert("Das braucht go-admin-circles.sql in Supabase."); });
    });
  }

  /* ---------- Circles und Gruppen: gleiche Liste ----------
     Circles: go-admin-circles.sql · Gruppen: go-admin-groups.sql */
  var ORG = {
    circle: { list: "go_admin_circles", sql: "go-admin-circles.sql", label: "Circle", fallback: "/assets/gogogo/gogogo-Zirkeltraining.jpg" },
    group: { list: "go_admin_groups", sql: "go-admin-groups.sql", label: "Gruppe", fallback: "/assets/gogogo/personaltraining-1600.webp" }
  };
  function orgState(kind) { st.orgs = st.orgs || {}; return st.orgs[kind]; }
  function loadOrgs(kind) {
    st.orgs = st.orgs || {};
    st.orgs[kind] = "loading";
    return host.rest("rpc/" + ORG[kind].list, { method: "POST", body: {} })
      .then(function (rows) {
        if (!st) return;
        /* Altlast ohne Ersteller und ohne Mitglieder (z. B. „Joschas Kreis“, an der alten Tabelle users) ausblenden */
        if (kind === "group") rows = (rows || []).filter(function (g) { return (g.owner && g.owner.id) || (g.members || []).length; });
        st.orgs[kind] = rows || [];
        paint();
      })
      .catch(function () { if (st) { st.orgs[kind] = "error"; paint(); } });
  }
  function orgById(kind, gid) {
    var l = orgState(kind);
    return (Array.isArray(l) ? l : []).filter(function (c) { return String(c.group_id) === String(gid); })[0];
  }
  function shortDay(at) {
    var d = new Date(at);
    return isNaN(d.getTime()) ? "" : d.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" }).replace(/,/, "");
  }
  function sqlHint(kind) { GoDialog.alert("Das braucht " + ORG[kind].sql + " in Supabase."); }
  function paintOrgs(kind) {
    var l = orgState(kind);
    if (l === "error") return '<p class="cp-hint">Liste nicht geladen. Ist ' + ORG[kind].sql + " in Supabase ausgeführt?</p>";
    if (!l) { loadOrgs(kind); return '<p class="cp-hint">Lade…</p>'; }
    if (l === "loading") return '<p class="cp-hint">Lade…</p>';
    st.cfs = st.cfs || {};
    var cf = st.cfs[kind] || (st.cfs[kind] = { loc: "", coach: "" });
    var locs = {}, coaches = {};
    l.forEach(function (c) {
      (c.locations || []).forEach(function (x) { locs[x] = 1; });
      if (c.owner && c.owner.id) coaches[c.owner.id] = c.owner.name || "Coach";
    });
    var list = l.filter(function (c) {
      if (cf.loc && (c.locations || []).indexOf(cf.loc) < 0) return false;
      if (cf.coach && !(c.owner && String(c.owner.id) === cf.coach)) return false;
      return true;
    });
    var filters = '<div class="ga-filters">' +
      '<select data-ga-cf="loc" data-gk="' + kind + '" aria-label="Ort"><option value="">Alle Orte</option>' + Object.keys(locs).sort().map(function (x) {
        return '<option value="' + esc(x) + '"' + (cf.loc === x ? " selected" : "") + ">" + esc(x) + "</option>";
      }).join("") + "</select>" +
      '<select data-ga-cf="coach" data-gk="' + kind + '" aria-label="Coach"><option value="">Alle Coaches</option>' + Object.keys(coaches).map(function (id) {
        return '<option value="' + esc(id) + '"' + (cf.coach === id ? " selected" : "") + ">" + esc(coaches[id]) + "</option>";
      }).join("") + "</select></div>";
    if (!l.length) return '<p class="cp-hint">' + (kind === "circle" ? "Noch keine Circles. Sie erscheinen, sobald Mitglieder die App mit ihrem Circle öffnen." : "Noch keine Gruppen.") + "</p>";
    function btn(act, gid, html) { return '<button type="button" class="ga-link" data-gx="' + act + '" data-gk="' + kind + '" data-gid="' + esc(gid) + '">' + html + "</button>"; }
    return filters + list.map(function (c) {
      var gid = c.group_id;
      var img = c.photo_url || ORG[kind].fallback;
      var coach = c.owner && c.owner.id ? "Coach: " + btn("coach", gid, esc(String(c.owner.name || "Coach").split(" ")[0])) : btn("coach", gid, "Coach hinzufügen");
      var mem = (c.members || []).map(function (m) {
        var mark = m.source === "admin" ? "*" : m.status && m.status !== "accepted" ? " (offen)" : "";
        return '<button type="button" class="ga-link" data-gx="member" data-gk="' + kind + '" data-gid="' + esc(m.id) + '">' + esc(String(m.name || "?").split(" ")[0]) + "</button>" + mark;
      }).join(", ");
      var places = btn("places", gid, esc((c.locations || []).length ? c.locations.join(", ") : "Ort hinzufügen")) + (c.online ? " · online möglich" : "");
      var last = (c.last || []).map(function (x) { return esc(shortDay(x.at)) + " · " + esc(String(x.n)) + " dabei"; }).join(", ");
      return '<div class="ga-item is-top ga-circ"><button type="button" class="ga-rectbtn" data-gx="photo" data-gk="' + kind + '" data-gid="' + esc(gid) + '" aria-label="Bild"><img class="ga-cimg" src="' + esc(img) + '" alt="" /></button>' +
        '<div class="ga-copy ga-rows"><div class="ga-r1"><b>' + esc(c.name || ORG[kind].label) + "</b></div>" +
        "<div>" + coach + "</div>" +
        "<div>Mitglieder: " + (mem || "–") + "</div>" +
        "<div>Orte: " + places + "</div>" +
        "<div>Zuletzt: " + (last || "–") + "</div></div>" +
        '<button type="button" class="ga-pill" data-gx="add" data-gk="' + kind + '" data-gid="' + esc(gid) + '">Teilnehmer hinzufügen</button></div>';
    }).join("") + (kind === "circle" ? '<p class="cp-hint">* vom Admin hinzugefügt. Im FFC-Leaderboard erscheinen sie, sobald sie dem Circle in FFC beigetreten sind (die App versucht das beim nächsten Öffnen).</p>' : '<p class="cp-hint">Höchstens 10 Mitglieder je Gruppe.</p>');
  }
  function orgCoach(kind, gid) {
    var c = orgById(kind, gid);
    if (!c) return;
    var coaches = (st.accounts || []).filter(isCoachAcc).sort(function (x, y) { return String(x.name || "").localeCompare(String(y.name || ""), "de"); });
    var items = coaches.map(function (a) { return { label: String(a.name || "Coach") + (c.owner && String(c.owner.id) === String(a.account_id) ? " ✓" : ""), value: String(a.account_id) }; });
    if (kind === "circle" && c.owner && c.owner.id) items.unshift({ label: "Coach entfernen", value: "none" });
    GoDialog.choose("Coach von " + (c.name || ORG[kind].label), items, { center: true, cancel: "Abbrechen" }).then(function (v) {
      if (!v) return;
      var rpc = kind === "circle" ? "go_admin_set_circle_coach" : "go_admin_set_group_owner";
      host.rest("rpc/" + rpc, { method: "POST", body: { p_group: String(gid), p_account: v === "none" ? null : v } })
        .then(function () { if (host.toast) host.toast(v === "none" ? "Coach entfernt" : "Coach gesetzt"); return loadOrgs(kind); })
        .catch(function () { sqlHint(kind); });
    });
  }
  /* Orte bearbeiten: Liste (Tippen entfernt), Ort hinzufügen über den Ortswähler mit Karte */
  function editPlaces(title, locs, opts, save) {
    var items = locs.map(function (x) { return { label: "✕ " + x, value: "rm:" + x }; });
    if (locs.length < 12) items.push({ label: "Ort hinzufügen", value: "add" });
    if (opts.online != null) items.push({ label: opts.online ? "Online möglich: ja" : "Online möglich: nein", value: "online" });
    GoDialog.choose(title, items, { center: true, sub: locs.length ? "Tippen auf einen Ort entfernt ihn." : "Noch kein Ort.", cancel: "Fertig" }).then(function (v) {
      if (!v) return;
      if (v === "online") return save(locs, !opts.online);
      if (v.indexOf("rm:") === 0) return save(locs.filter(function (x) { return x !== v.slice(3); }), opts.online);
      if (v === "add" && global.goPickPlace) {
        return global.goPickPlace("Ort hinzufügen").then(function (name) {
          if (!name || locs.some(function (x) { return x.toLowerCase() === name.toLowerCase(); })) return save(locs, opts.online);
          return save(locs.concat([name]), opts.online);
        });
      }
    });
  }
  function orgPlaces(kind, gid) {
    var c = orgById(kind, gid);
    if (!c) return;
    editPlaces("Orte von " + (c.name || ORG[kind].label), (c.locations || []).slice(), { online: kind === "circle" ? !!c.online : null }, function (next, online) {
      var req = kind === "circle"
        ? host.rest("rpc/go_admin_save_circle_places", { method: "POST", body: { p_group: String(gid), p_locations: next, p_online: !!online } })
        : host.rest("rpc/go_admin_save_group_places", { method: "POST", body: { p_group: String(gid), p_locations: next } });
      return req.then(function () {
        c.locations = next;
        if (kind === "circle") c.online = !!online;
        paint();
        setTimeout(function () { orgPlaces(kind, gid); }, 0);
      }).catch(function () { sqlHint(kind); });
    });
  }
  function userPlaces(id) {
    var ci = coachInfo(id);
    var a = (st.accounts || []).filter(function (x) { return String(x.account_id) === String(id); })[0] || {};
    editPlaces("Orte von " + String(a.name || "Nutzer").split(" ")[0], placeList(ci.workout_places), { online: null }, function (next) {
      return host.rest("rpc/go_admin_update_account", { method: "POST", body: { p_account: id, p_places: next } })
        .then(function () {
          (st.coachInfo[String(id)] || (st.coachInfo[String(id)] = {})).workout_places = next;
          paint();
          setTimeout(function () { userPlaces(id); }, 0);
        })
        .catch(function () { GoDialog.alert("Das braucht go-admin-groups.sql in Supabase."); });
    });
  }
  /* Foto ändern: Geräte-Auswahl öffnet sich, Bild wird komprimiert gespeichert */
  function pickPhoto(onUrl) {
    var inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "image/*";
    inp.hidden = true;
    document.body.appendChild(inp);
    inp.addEventListener("change", function () {
      var f = inp.files && inp.files[0];
      inp.remove();
      if (!f) return;
      if (host.toast) host.toast("Foto wird gespeichert …");
      if (global.goCompressPhoto) global.goCompressPhoto(f, function (url) { if (url) onUrl(url); });
      else {
        var r = new FileReader();
        r.onload = function () { onUrl(String(r.result || "")); };
        r.readAsDataURL(f);
      }
    });
    inp.click();
  }
  /* Bild groß mit Stift (Circles und Gruppen) */
  /* ---------- Orte (go-orte-plus.sql): Liste wie Circles, Namensänderungen der Nutzer freigeben ---------- */
  function loadPlaces() {
    st.places = "loading";
    return host.rest("rpc/go_admin_places", { method: "POST", body: {} })
      .then(function (r) { st.places = r || []; if (st.tab === "places") paint(); })
      .catch(function () { st.places = "error"; if (st.tab === "places") paint(); });
  }
  function placeById(id) { return (Array.isArray(st.places) ? st.places : []).filter(function (p) { return String(p.id) === String(id); })[0]; }
  function paintPlaces() {
    var l = st.places;
    if (l === "error") return '<p class="cp-hint">Liste nicht geladen. Ist go-orte-plus.sql in Supabase ausgeführt?</p>';
    if (!l) { loadPlaces(); return '<p class="cp-hint">Lade…</p>'; }
    if (l === "loading") return '<p class="cp-hint">Lade…</p>';
    if (!l.length) return '<p class="cp-hint">Noch keine Orte.</p>';
    /* offene Namensänderungen zuerst */
    var list = l.slice().sort(function (a, b) {
      var oa = (a.renames || []).length + (a.photos || []).length, ob = (b.renames || []).length + (b.photos || []).length;
      return (ob ? 1 : 0) - (oa ? 1 : 0) || (b.events || 0) - (a.events || 0) || String(a.name).localeCompare(String(b.name), "de");
    });
    function btn(act, id, html, extra) { return '<button type="button" class="ga-link" data-gpl="' + act + '" data-pid="' + esc(id) + '"' + (extra || "") + ">" + html + "</button>"; }
    return '<p class="cp-hint">Foto antippen oder ein Bild darauf ziehen: ändern. Name antippen: umbenennen (gilt dann auch in Events und bei „Meine Orte“).</p>' + list.map(function (p) {
      var img = p.photo_url || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'%3E%3Crect width='10' height='10' fill='%23E6DED0'/%3E%3C/svg%3E";
      var ppl = (p.people || []).map(function (m) {
        return '<button type="button" class="ga-link" data-gpl="person" data-pid="' + esc(m.id) + '">' + esc(String(m.name || "?").split(" ")[0]) + "</button>";
      }).join(", ");
      var ren = (p.renames || []).map(function (r) {
        return '<div class="ga-r1"><b>Neuer Name: „' + esc(r.new_name) + "“</b> von " + esc(String(r.by || "?").split(" ")[0]) + " · " + esc(shortDay(r.at)) + " " +
          btn("ok", p.id, "Freigeben", ' data-rid="' + esc(r.id) + '"') + " · " + btn("no", p.id, "Ablehnen", ' data-rid="' + esc(r.id) + '"') + "</div>";
      }).join("");
      /* Nutzerfotos (go-place-photos.sql): bis zur Freigabe sieht sie nur der Hochlader */
      var pho = (p.photos || []).map(function (f) {
        return '<div class="ga-r1" style="display:flex;align-items:center;gap:8px"><a href="' + esc(f.url) + '" target="_blank" rel="noopener"><img src="' + esc(f.url) + '" alt="" style="width:56px;height:56px;object-fit:cover;border-radius:8px;display:block" /></a>' +
          "<span><b>Neues Foto</b> von " + esc(String(f.by || "?").split(" ")[0]) + " · " + esc(shortDay(f.at)) + "<br>" +
          btn("pok", p.id, "Freigeben", ' data-rid="' + esc(f.id) + '"') + " · " + btn("pno", p.id, "Ablehnen", ' data-rid="' + esc(f.id) + '"') + "</span></div>";
      }).join("");
      var map = p.lat != null && p.lng != null
        ? '<a class="ga-link" href="https://www.openstreetmap.org/?mlat=' + esc(p.lat) + "&mlon=" + esc(p.lng) + '#map=17/' + esc(p.lat) + "/" + esc(p.lng) + '" target="_blank" rel="noopener">Karte</a>' : "ohne Koordinaten";
      return '<div class="ga-item is-top ga-circ"><button type="button" class="ga-rectbtn" data-gpl="photo" data-pid="' + esc(p.id) + '" aria-label="Foto"><img class="ga-cimg" src="' + esc(img) + '" alt="" /></button>' +
        '<div class="ga-copy ga-rows"><div class="ga-r1">' + btn("rename", p.id, "<b>" + esc(p.name) + "</b>") + "</div>" + ren + pho +
        "<div>Events: " + esc(String(p.events || 0)) + (p.last ? " · zuletzt " + esc(shortDay(p.last)) : "") + "</div>" +
        "<div>Meine Orte bei: " + (ppl || "–") + "</div>" +
        "<div>" + map + (p.creator ? " · angelegt von " + esc(String(p.creator).split(" ")[0]) : "") + "</div>" +
        (p.photo_credit ? '<div style="opacity:.6;font-size:12px">' + esc(p.photo_credit) + "</div>" : "") + "</div></div>";
    }).join("");
  }
  /* ---------- Alternativen-Katalog (go-alternativen.sql, alternatives.js) ---------- */
  function loadAlts() {
    if (!global.GoAlternatives) { st.altRows = "error"; return; }
    st.altRows = "loading";
    GoAlternatives.init({ rest: host.rest, me: me });
    GoAlternatives.loadCatalog(true)
      .then(function (r) { st.altRows = r || []; if (st.tab === "alts") paint(); })
      .catch(function () { st.altRows = "error"; if (st.tab === "alts") paint(); });
  }
  function paintAlts() {
    var l = st.altRows;
    if (l === "error") return '<p class="cp-hint">Liste nicht geladen. Ist go-alternativen.sql in Supabase ausgeführt?</p>';
    if (!l) { loadAlts(); return '<p class="cp-hint">Lade…</p>'; }
    if (l === "loading") return '<p class="cp-hint">Lade…</p>';
    var GA = global.GoAlternatives;
    var top = '<p class="cp-hint">Kleine Varianten statt eines Events. Passung bestimmt, bei welchen Events sie erscheinen; ohne Coach-Auswahl sieht jeder Nutzer sein Level ±1. Titel antippen: bearbeiten.</p>' +
      '<p><button type="button" class="ga-link" data-galt="new"><b>+ Neue Alternative</b></button></p>';
    if (!l.length) return top + '<p class="cp-hint">Noch keine Alternativen.</p>';
    return top + GA.FITS.map(function (f) {
      var rows = l.filter(function (a) { return (a.fits || [])[0] === f.key; });
      if (!rows.length) return "";
      return "<h3 style=\"margin:18px 0 6px;font-size:15px\">" + esc(f.label) + "</h3>" + rows.map(function (a) {
        return '<div class="ga-item is-top"><div class="ga-copy ga-rows" style="' + (a.is_active === false ? "opacity:.45" : "") + '">' +
          '<div class="ga-r1"><button type="button" class="ga-link" data-galt="edit" data-aid="' + esc(a.id) + '"><b>' + esc(a.title) + "</b></button></div>" +
          (a.description ? "<div>" + esc(a.description) + "</div>" : "") +
          '<div style="opacity:.7;font-size:12px">' + esc(GA.metaText(a)) + ((a.goals || []).length ? " · Ziele: " + esc(a.goals.join(", ")) : "") + "</div>" +
          '<div><button type="button" class="ga-link" data-galt="toggle" data-aid="' + esc(a.id) + '">' + (a.is_active === false ? "Aktivieren" : "Deaktivieren") + "</button> · " +
          '<button type="button" class="ga-link" data-galt="del" data-aid="' + esc(a.id) + '">Löschen</button></div>' +
          "</div></div>";
      }).join("");
    }).join("");
  }
  /* Bearbeiten in Schritten: Titel + Beschreibung → Level → Art → Passung → Ziele */
  function editAlt(a) {
    var GA = global.GoAlternatives;
    if (!global.GoDialog || !GA) return;
    a = a || {};
    var d = { title: a.title || "", description: a.description || "", level: a.level || 1, category: a.category || "kraft", fits: (a.fits || []).slice(), goals: (a.goals || []).slice() };
    GoDialog.form(a.id ? "Alternative bearbeiten" : "Neue Alternative", {
      value: d.title, maxLength: 90, placeholder: "Was man macht, z. B. 50 Liegestütz + 50 Kniebeugen",
      area: { value: d.description, maxLength: 240, placeholder: "Hinweis (optional)" }, ok: "Weiter"
    }).then(function (r) {
      if (!r || !r.text) return null;
      d.title = r.text; d.description = r.text2;
      return GoDialog.choose("Level", [1, 2, 3].map(function (n) { return { label: "Level " + n + (n === d.level ? " ✓" : ""), value: String(n) }; }));
    }).then(function (lv) {
      if (!lv) return null;
      d.level = Number(lv);
      return GoDialog.choose("Eintragen als", GA.CATS.map(function (c) { return { label: c.label + (c.key === d.category ? " ✓" : ""), value: c.key }; }));
    }).then(function (cat) {
      if (!cat) return null;
      d.category = cat;
      return GoDialog.pick("Ersetzt diese Events (erstes = Hauptgruppe)", GA.FITS.map(function (f) {
        return { label: f.label, value: f.key, checked: d.fits.indexOf(f.key) >= 0 };
      }), { ok: "Weiter" });
    }).then(function (fits) {
      if (!fits) return null;
      if (!fits.length) { GoDialog.alert("Mindestens eine Passung wählen."); return null; }
      /* Hauptgruppe bleibt vorn, wenn sie weiter gewählt ist */
      var main = d.fits[0] && fits.indexOf(d.fits[0]) >= 0 ? d.fits[0] : fits[0];
      d.fits = [main].concat(fits.filter(function (k) { return k !== main; }));
      return GoDialog.pick("Passt besonders zu (optional)", GA.GOALS.map(function (g) {
        return { label: g, value: g, checked: d.goals.indexOf(g) >= 0 };
      }), { ok: "Speichern" });
    }).then(function (goals) {
      if (!goals) return;
      d.goals = goals;
      var body = { title: d.title, description: d.description || null, level: d.level, category: d.category, fits: d.fits, goals: d.goals, updated_at: new Date().toISOString() };
      var req = a.id
        ? host.rest("go_alternatives?id=eq." + encodeURIComponent(a.id), { method: "PATCH", prefer: "return=minimal", body: body })
        : host.rest("go_alternatives", { method: "POST", prefer: "return=minimal", body: body });
      return req.then(function () { GA.invalidate(); loadAlts(); })
        .catch(function () { GoDialog.alert("Speichern ging nicht. Nur Admins dürfen den Katalog ändern (go-alternativen.sql)."); });
    });
  }
  function onAlt(t) {
    var act = t.getAttribute("data-galt"), id = t.getAttribute("data-aid");
    var a = (Array.isArray(st.altRows) ? st.altRows : []).filter(function (x) { return String(x.id) === String(id); })[0];
    if (act === "new") return editAlt(null);
    if (!a) return;
    if (act === "edit") return editAlt(a);
    var done = function () { global.GoAlternatives.invalidate(); loadAlts(); };
    if (act === "toggle") {
      return host.rest("go_alternatives?id=eq." + encodeURIComponent(a.id), { method: "PATCH", prefer: "return=minimal", body: { is_active: a.is_active === false } })
        .then(done).catch(function () { GoDialog.alert("Ging nicht."); });
    }
    if (act === "del") {
      return GoDialog.confirm("„" + a.title + "“ löschen? Zuordnungen bei Coachees fallen weg. Deaktivieren behält sie.", { ok: "Löschen" }).then(function (ok) {
        if (!ok) return;
        return host.rest("go_alternatives?id=eq." + encodeURIComponent(a.id), { method: "DELETE", prefer: "return=minimal" })
          .then(done).catch(function () { GoDialog.alert("Ging nicht."); });
      });
    }
  }

  function onPlace(t) {
    var act = t.getAttribute("data-gpl"), id = t.getAttribute("data-pid"), rid = t.getAttribute("data-rid");
    if (act === "person") { st.tab = "coaches"; paint(); openInfo(id); return; }
    var p = placeById(id);
    if (!p) return;
    var done = function (msg) { if (host.toast) host.toast(msg); return loadPlaces(); };
    var fail = function () { GoDialog.alert("Ging nicht. Ist go-orte-plus.sql in Supabase ausgeführt?"); };
    if (act === "ok" || act === "no") {
      host.rest("rpc/go_admin_rename_place", { method: "POST", body: { p_place: id, p_name: "", p_rename: rid, p_ok: act === "ok" } })
        .then(function () { return done(act === "ok" ? "Name übernommen" : "Abgelehnt"); }).catch(fail);
      return;
    }
    if (act === "pok" || act === "pno") {
      host.rest("rpc/go_admin_place_photo_review", { method: "POST", body: { p_photo: rid, p_ok: act === "pok" } })
        .then(function () { return done(act === "pok" ? "Foto freigegeben" : "Foto abgelehnt"); })
        .catch(function () { GoDialog.alert("Ging nicht. Ist go-place-photos.sql in Supabase ausgeführt?"); });
      return;
    }
    if (act === "rename") {
      GoDialog.prompt("Name des Orts", p.name, { ok: "Speichern" }).then(function (v) {
        v = String(v || "").trim();
        if (!v || v === p.name) return;
        return host.rest("rpc/go_admin_rename_place", { method: "POST", body: { p_place: id, p_name: v } })
          .then(function () { return done("Umbenannt"); }).catch(fail);
      });
      return;
    }
    if (act === "photo") {
      var inp = document.createElement("input");
      inp.type = "file";
      inp.accept = "image/*";
      inp.hidden = true;
      document.body.appendChild(inp);
      inp.addEventListener("change", function () {
        var f = inp.files && inp.files[0];
        inp.remove();
        if (f) placeFile(id, f);
      });
      inp.click();
    }
  }
  /* Foto eines Orts: in den Bildspeicher laden (keine data-URL in der Datenbank), dann als Titelbild setzen */
  function placeFile(id, file) {
    if (!file || !/^image\//.test(file.type || "")) { if (host.toast) host.toast("Bitte ein Bild"); return; }
    if (!global.GoExMedia || !GoExMedia.uploadImage) { GoDialog.alert("Upload gerade nicht verfügbar."); return; }
    if (host.toast) host.toast("Foto wird hochgeladen …");
    GoExMedia.uploadImage(file, "places").then(function (url) {
      return host.rest("rpc/go_admin_place_photo", { method: "POST", body: { p_place: id, p_url: url, p_credit: "" } });
    }).then(function () {
      if (host.toast) host.toast("Foto gespeichert");
      return loadPlaces();
    }).catch(function () { GoDialog.alert("Ging nicht. Ist go-orte-plus.sql in Supabase ausgeführt?"); });
  }
  /* Drag & Drop (Desktop): Bild auf das Foto eines Orts ziehen */
  function onPlaceDrag(e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-gpl="photo"]') : null;
    if (!t) return;
    e.preventDefault();
    if (e.type === "dragover") { t.classList.add("is-drop"); if (e.dataTransfer) e.dataTransfer.dropEffect = "copy"; return; }
    t.classList.remove("is-drop");
    if (e.type !== "drop") return;
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) placeFile(t.getAttribute("data-pid"), f);
  }
  function orgPhoto(kind, gid) {
    var c = orgById(kind, gid);
    if (!c) return;
    var box = document.createElement("div");
    box.className = "ga-info";
    box.innerHTML = '<div class="ga-info__card" role="dialog" aria-modal="true"><div class="ga-photo"><img src="' + esc(c.photo_url || ORG[kind].fallback) + '" alt="" />' +
      '<button type="button" class="ga-pen" data-gp-pen="1" aria-label="Foto ändern">' + PEN + "</button></div>" +
      '<p class="ga-info__name" style="text-align:center">' + esc(c.name || ORG[kind].label) + "</p>" +
      '<div class="ga-info__btns"><button type="button" class="is-quiet" data-gi-close="1">Schließen</button></div></div>';
    document.body.appendChild(box);
    box.addEventListener("click", function (e) {
      if (e.target === box || e.target.closest("[data-gi-close]")) { box.remove(); return; }
      if (!e.target.closest("[data-gp-pen]")) return;
      pickPhoto(function (url) {
        var req = kind === "circle"
          ? host.rest("rpc/go_set_circle_photo", { method: "POST", body: { p_group: String(gid), p_url: url } })
          : host.rest("rpc/go_admin_set_group_photo", { method: "POST", body: { p_group: String(gid), p_url: url } });
        req.then(function () {
          c.photo_url = url;
          var im = box.querySelector(".ga-photo img");
          if (im) im.src = url;
          paint();
          if (host.toast) host.toast("Foto gespeichert");
        }).catch(function () { sqlHint(kind); });
      });
    });
  }
  function orgAdd(kind, gid) {
    var c = orgById(kind, gid);
    if (!c) return;
    var have = {};
    (c.members || []).forEach(function (m) { have[String(m.id)] = 1; });
    if (c.owner && c.owner.id) have[String(c.owner.id)] = 1;
    host.rest("go_accounts?select=id,name&order=name.asc&limit=1000").catch(function () { return st.accounts.map(function (a) { return { id: a.account_id, name: a.name }; }); })
      .then(function (rows) {
        var items = (rows || []).filter(function (r) { return r && r.id && !have[String(r.id)]; })
          .map(function (r) { return { label: r.name || "?", value: String(r.id) }; });
        return GoDialog.pick("Teilnehmer hinzufügen zu " + (c.name || ORG[kind].label), items, { ok: "Hinzufügen", cancel: "Abbrechen", empty: "Alle Nutzer sind schon dabei." });
      })
      .then(function (ids) {
        if (!ids || !ids.length) return;
        var rpc = kind === "circle" ? "go_admin_add_circle_members" : "go_admin_add_group_members";
        return host.rest("rpc/" + rpc, { method: "POST", body: { p_group: String(gid), p_ids: ids } })
          .then(function () { if (host.toast) host.toast(ids.length + " Teilnehmer hinzugefügt"); return loadOrgs(kind); })
          .catch(function (err) {
            if (/group_full/.test(String((err && err.message) || ""))) GoDialog.alert("Die Gruppe ist voll (höchstens 10 Mitglieder).");
            else sqlHint(kind);
          });
      });
  }

  /* ---------- Tickets (go-admin-tickets.sql): Änderungswünsche sammeln und zum Kopieren für Claude ---------- */
  var TK_AREAS = {
    frontend: { label: "Frontend", sections: {
      "Aktuell-Feed": ["Feed-Karten", "Filter", "Herz und Kommentare", "Bubble-Chat", "Mitteilungen", "Posten"],
      "Woche": ["Wochen-Reels", "Wochenplan wählen", "Events und Termine", "Kalender", "Tagebuch", "Trainingslog"],
      "Team": ["Coach", "Gruppe", "Gesichter", "Einladen", "Stempelkarte"],
      "Plus": ["Inhaltsverzeichnis", "Ernährung", "Friday Fitness Circle", "Leaderboard", "Aufzeichnungen", "HYROX Doubles", "Circle verwalten", "Buchungen"],
      "Profil": ["Foto", "Ziele", "Orte", "Login", "WhatsApp-Erinnerung", "Datenschutz", "Coach werden"],
      "Allgemein": ["Navigation und Pille", "Onboarding", "Design", "Geschwindigkeit", "PWA und Installation"]
    } },
    backend: { label: "Backend", sections: {
      "Nachrichten": ["Liste", "Filter", "Gemeldet", "Mitteilung an alle"],
      "Erinnerungen": ["WhatsApp-Texte", "Zeitpunkt", "Liste"],
      "Nutzer": ["Liste", "Filter", "Rollen", "Wochenplan", "Circle-Aufzeichnungen", "Stempelkarte", "Profil-Infos"],
      "Editor": ["Wochenpläne", "Events", "Übungen", "Videos"],
      "Social Media Links": ["Freigabe", "Liste"],
      "Circles": ["Liste", "Coach", "Teilnehmer", "Orte", "Foto"],
      "Orte": ["Liste", "Namensänderungen", "Foto", "Personen"],
      "Gruppen": ["Liste", "Coach", "Teilnehmer", "Orte", "Foto"],
      "Tickets": ["Liste", "Formular"],
      "Datenbank": ["Tabellen", "Rechte", "Import", "Auswertung"]
    } }
  };
  var TK_STATUS = ["offen", "in Arbeit", "erledigt"];
  function loadTickets() {
    st.tickets = "loading";
    return host.rest("go_tickets?select=*&order=id.desc&limit=500")
      .then(function (r) { if (st) { st.tickets = r || []; paint(); } })
      .catch(function () { if (st) { st.tickets = "missing"; paint(); } });
  }
  function tkWhen(at) {
    var d = new Date(at);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" }) + ", " +
      d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
  }
  function tkPath(t) { return [(TK_AREAS[t.area] || {}).label || t.area, t.section, t.sub].filter(Boolean).join(" › "); }
  function tkText(t) {
    var urls = tkImgs(t).filter(function (u) { return /^https?:/.test(u); });
    return "Ticket #" + t.id + " · " + tkWhen(t.created_at) + " · " + (t.created_name || "?") + " · Status: " + t.status + "\n" + tkPath(t) + "\n" + t.body +
      (t.tech_note ? "\nTechnik: " + t.tech_note : "") + (urls.length ? "\nScreenshots: " + urls.join(" ") : "");
  }
  function tkImgs(t) { return Array.isArray(t && t.images) ? t.images.filter(Boolean) : []; }
  function tkShot(imgs, attrs, delAttrs) {
    var n = imgs.length;
    if (n && delAttrs) return '<span class="ga-tk__shotwrap">' + tkShot(imgs, attrs) + '<button type="button" class="ga-tk__x"' + delAttrs + ' aria-label="Screenshot entfernen">×</button></span>';
    return '<button type="button" class="ga-tk__shot' + (n ? "" : " is-empty") + '"' + attrs +
      (n ? ' style="background-image:url(&quot;' + esc(imgs[0]).replace(/"/g, "%22") + '&quot;)" aria-label="Screenshots ansehen">' + (n > 1 ? "<i>" + n + "</i>" : "") : ' aria-label="Screenshot hochladen">+ Bild') + "</button>";
  }
  /* Sortieren wie bei Nutzer (Reihenfolge je Admin im Browser) */
  var TS = [["id", "Nummer", "num"], ["created", "Datum", "date"], ["status", "Status", "rank"], ["area", "Bereich", "text"], ["section", "Abschnitt", "text"], ["sub", "Unterkategorie", "text"], ["who", "Admin", "text"], ["shots", "Screenshots", "num"]];
  function tsKey() { return "ga_tk_sort_" + (me() || "anon"); }
  function tsGet() {
    if (st.ts) return st.ts;
    try { var v = JSON.parse(localStorage.getItem(tsKey()) || "null"); if (Array.isArray(v)) return (st.ts = v); } catch (e) {}
    return (st.ts = []);
  }
  function tsSave() { try { localStorage.setItem(tsKey(), JSON.stringify(st.ts || [])); } catch (e) {} }
  function tsVal(t, k) {
    if (k === "id") return Number(t.id) || 0;
    if (k === "created") return String(t.created_at || "");
    if (k === "status") return TK_STATUS.indexOf(t.status);
    if (k === "area") return (TK_AREAS[t.area] || {}).label || String(t.area || "");
    if (k === "section") return String(t.section || "");
    if (k === "sub") return String(t.sub || "");
    if (k === "who") return String(t.created_name || "");
    if (k === "shots") return tkImgs(t).length;
    return "";
  }
  function tsCompare(x, y) {
    var list = tsGet();
    for (var i = 0; i < list.length; i++) {
      var dir = list[i].d === "desc" ? -1 : 1;
      var a = tsVal(x, list[i].k), b = tsVal(y, list[i].k);
      var ea = a === "" || a == null, eb = b === "" || b == null;
      if (ea || eb) { if (ea !== eb) return ea ? 1 : -1; continue; }
      var c = typeof a === "number" ? a - b : String(a).localeCompare(String(b), "de", { numeric: true });
      if (c) return c * dir;
    }
    return (Number(y.id) || 0) - (Number(x.id) || 0);
  }
  function tsDirs(k) {
    var t = (TS.filter(function (u) { return u[0] === k; })[0] || [])[2];
    if (t === "date") return [["asc", "alt → neu"], ["desc", "neu → alt"]];
    if (t === "rank") return [["asc", "offen zuerst"], ["desc", "erledigt zuerst"]];
    if (t === "num") return [["asc", "aufsteigend"], ["desc", "absteigend"]];
    return [["asc", "A → Z"], ["desc", "Z → A"]];
  }
  function tsBar() {
    var list = tsGet();
    var btn = '<button type="button" class="ga-usbtn' + (st.tsOpen ? " is-open" : "") + '" data-ga-ts="toggle">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16M3.5 16.5 7 20l3.5-3.5M17 20V4M13.5 7.5 17 4l3.5 3.5"/></svg>' +
      "Sortieren nach" + (list.length ? " · " + list.length : "") + "</button>";
    if (!st.tsOpen) return '<div class="ga-us">' + btn + "</div>";
    return '<div class="ga-us">' + btn + '<div class="ga-uspanel">' +
      list.map(function (r, i) {
        return '<div class="ga-usrow"><span class="ga-usno">' + (i + 1) + "</span>" +
          '<select data-ga-tsk="' + i + '" aria-label="Feld">' + TS.map(function (u) {
            return '<option value="' + u[0] + '"' + (u[0] === r.k ? " selected" : "") + ">" + u[1] + "</option>";
          }).join("") + "</select>" +
          '<select data-ga-tsd="' + i + '" aria-label="Richtung">' + tsDirs(r.k).map(function (d) {
            return '<option value="' + d[0] + '"' + (d[0] === r.d ? " selected" : "") + ">" + d[1] + "</option>";
          }).join("") + "</select>" +
          (i ? '<button type="button" class="ga-usx" data-ga-ts="up" data-i="' + i + '" aria-label="nach oben">↑</button>' : '<span class="ga-usx"></span>') +
          '<button type="button" class="ga-usx" data-ga-ts="del" data-i="' + i + '" aria-label="Sortierung entfernen">×</button></div>';
      }).join("") +
      '<button type="button" class="ga-link" data-ga-ts="add">+ Sortierung hinzufügen</button>' +
      (list.length ? ' · <button type="button" class="ga-link" data-ga-ts="clear">Sortierung löschen</button>' : "") +
      "</div></div>";
  }
  function onTicketSort(t) {
    var act = t.getAttribute("data-ga-ts"), i = parseInt(t.getAttribute("data-i"), 10);
    var list = tsGet();
    if (act === "toggle") st.tsOpen = !st.tsOpen;
    else if (act === "add") {
      var used = list.map(function (r) { return r.k; });
      var next = TS.filter(function (u) { return used.indexOf(u[0]) === -1; })[0];
      if (next) list.push({ k: next[0], d: next[2] === "date" || next[0] === "id" ? "desc" : "asc" });
    } else if (act === "del") list.splice(i, 1);
    else if (act === "up" && i > 0) { var tmp = list[i - 1]; list[i - 1] = list[i]; list[i] = tmp; }
    else if (act === "clear") list.length = 0;
    tsSave();
    paint();
  }
  /* Screenshots groß: ansehen, hinzufügen, entfernen */
  function tkViewer(tk) {
    var old = document.querySelector(".ga-tkv");
    if (old) old.remove();
    var box = document.createElement("div");
    box.className = "ga-tkv";
    var imgs = tkImgs(tk);
    box.innerHTML = '<div class="ga-tkv__bar"><button type="button" data-tkv="add">Screenshot hinzufügen</button><button type="button" data-tkv="close">Schließen</button></div>' +
      imgs.map(function (u, i) {
        return '<div class="ga-tkv__one"><img src="' + esc(u) + '" alt="Screenshot ' + (i + 1) + '" /><div class="ga-tkv__bar"><button type="button" data-tkv="del" data-i="' + i + '">Entfernen</button></div></div>';
      }).join("");
    document.body.appendChild(box);
    box.addEventListener("click", function (e) {
      var b = e.target.closest("[data-tkv]");
      if (e.target === box || (b && b.getAttribute("data-tkv") === "close")) { box.remove(); return; }
      if (!b) return;
      var act = b.getAttribute("data-tkv");
      if (act === "add") { tkAddShot(tk, function () { tkViewer(tk); }); return; }
      if (act === "del") {
        GoDialog.confirm("Screenshot entfernen?", { ok: "Entfernen", cancel: "Abbrechen" }).then(function (yes) {
          if (!yes) return;
          var next = tkImgs(tk).slice();
          next.splice(Number(b.getAttribute("data-i")), 1);
          tkSaveShots(tk, next, function () { if (next.length) tkViewer(tk); else box.remove(); });
        });
      }
    });
  }
  function tkSaveShots(tk, list, done) {
    host.rest("go_tickets?id=eq." + tk.id, { method: "PATCH", prefer: "return=minimal", body: { images: list, updated_at: new Date().toISOString() } })
      .then(function () { tk.images = list; paint(); if (done) done(); })
      .catch(function () { GoDialog.alert("Speichern ging nicht (go-admin-tickets-bilder.sql ausgeführt?)"); });
  }
  function tkAddShot(tk, done) {
    pickPhoto(function (url) { tkSaveShots(tk, tkImgs(tk).concat([url]), done); });
  }
  function tkSelect(id, label, opts, cur) {
    return '<label class="ga-tk__l">' + esc(label) + '<select id="' + id + '">' + opts.map(function (o) {
      return '<option value="' + esc(o[0]) + '"' + (o[0] === cur ? " selected" : "") + ">" + esc(o[1]) + "</option>";
    }).join("") + "</select></label>";
  }
  function tkForm() {
    var d = st.tkDraft || (st.tkDraft = { area: "frontend", section: "", sub: "", body: "" });
    var secs = Object.keys(TK_AREAS[d.area].sections);
    if (secs.indexOf(d.section) < 0) d.section = secs[0];
    var subs = TK_AREAS[d.area].sections[d.section].concat(["Sonstiges"]);
    if (subs.indexOf(d.sub) < 0) d.sub = subs[0];
    return '<div class="ga-tk__form">' +
      '<div class="ga-tk__row">' + tkSelect("gt-area", "Bereich", Object.keys(TK_AREAS).map(function (k) { return [k, TK_AREAS[k].label]; }), d.area) +
      tkSelect("gt-sec", d.area === "frontend" ? "Abschnitt" : "Admin-Bereich", secs.map(function (x) { return [x, x]; }), d.section) +
      tkSelect("gt-sub", "Unterkategorie", subs.map(function (x) { return [x, x]; }), d.sub) + "</div>" +
      '<label class="ga-tk__l">Wunsch<textarea id="gt-body" rows="4" placeholder="Was soll sich wo ändern?">' + esc(d.body) + "</textarea></label>" +
      '<div class="ga-tk__shots">' + (d.images || []).map(function (u, i) { return tkShot([u], "", ' data-gt="formshotdel" data-i="' + i + '"'); }).join("") + tkShot([], ' data-gt="formshot"') + "</div>" +
      '<div class="ga-tk__btns"><button type="button" class="ga-btn5" data-gt="cancel">Abbrechen</button><button type="button" class="ga-btn5 is-dark" data-gt="save">Ticket speichern</button></div></div>';
  }
  function paintTickets() {
    if (!st.tickets) { loadTickets(); return '<p class="cp-hint">Lädt …</p>'; }
    if (st.tickets === "loading") return '<p class="cp-hint">Lädt …</p>';
    if (st.tickets === "missing") return '<p class="cp-hint">Tickets brauchen go-admin-tickets.sql in Supabase.</p>';
    var all = st.tickets;
    var f = nfOf("tickets");
    var list = all.filter(function (t) {
      if (f.status && t.status !== f.status) return false;
      if (f.area && t.area !== f.area) return false;
      if (f.section && t.section !== f.section) return false;
      if (f.sub && (t.sub || "") !== f.sub) return false;
      if (f.who && (t.created_name || "") !== f.who) return false;
      if (f.shots === "mit" && !tkImgs(t).length) return false;
      if (f.shots === "ohne" && tkImgs(t).length) return false;
      return true;
    }).sort(tsCompare);
    var secs = uniq(all.map(function (t) { return t.section; }));
    var open = list.filter(function (t) { return t.status !== "erledigt"; });
    return (st.tkNew ? tkForm() : '<div class="ga-tk__top"><button type="button" class="ga-btn5 is-dark" data-gt="new">Neues Ticket</button>' +
        (open.length ? '<button type="button" class="ga-btn5" data-gt="copyall">' + open.length + " offen kopieren</button>" : "") + "</div>") +
      selBar("tickets", [
        ["status", "Status", TK_STATUS.map(function (x) { return [x, x]; })],
        ["area", "Bereich", Object.keys(TK_AREAS).map(function (k) { return [k, TK_AREAS[k].label]; })],
        ["section", "Abschnitt", secs.map(function (x) { return [x, x]; })],
        ["sub", "Unterkategorie", uniq(all.filter(function (t) { return !f.section || t.section === f.section; }).map(function (t) { return t.sub || ""; })).sort(function (x, y) { return x.localeCompare(y, "de"); }).map(function (x) { return [x, x]; })],
        ["who", "Admin", uniq(all.map(function (t) { return t.created_name || ""; })).map(function (x) { return [x, x]; })],
        ["shots", "Screenshots", [["mit", "mit Screenshot"], ["ohne", "ohne Screenshot"]]]
      ], list.length, all.length, "Tickets") + tsBar() +
      (list.length ? list.map(function (t) {
        var imgs = tkImgs(t);
        return '<div class="ga-tk is-row' + (t.status === "erledigt" ? " is-done" : "") + '">' +
          tkShot(imgs, ' data-gt="' + (imgs.length ? "shots" : "shot") + '" data-gt-id="' + t.id + '"', ' data-gt="shotdel" data-gt-id="' + t.id + '"') +
          '<div class="ga-tk__main"><div class="ga-tk__meta"><b>#' + t.id + "</b>" + esc(tkWhen(t.created_at)) + (t.sub ? " · " + esc(t.sub) : "") + "</div>" +
          '<p class="ga-tk__body">' + esc(t.body) + "</p>" +
          '<textarea class="ga-tk__note" data-gt-note="' + t.id + '" rows="' + Math.min(6, Math.max(1, String(t.tech_note || "").split("\n").length + Math.floor(String(t.tech_note || "").length / 70))) + '" placeholder="Technische Umsetzbarkeit …">' + esc(t.tech_note || "") + "</textarea>" +
          '<div class="ga-tk__acts"><button type="button" class="ga-link" data-gt="copy" data-gt-id="' + t.id + '">Kopieren</button>' +
          '<button type="button" class="ga-link" data-gt="del" data-gt-id="' + t.id + '">Löschen</button></div></div>' +
          '<div class="ga-tk__pills"><select class="is-' + (t.status === "in Arbeit" ? "arbeit" : t.status === "erledigt" ? "erledigt" : "offen") + '" data-gt-status="' + t.id + '" aria-label="Status">' +
          TK_STATUS.map(function (x) { return '<option' + (x === t.status ? " selected" : "") + ">" + x + "</option>"; }).join("") + "</select>" +
          '<span class="ga-tk__pill">' + esc((TK_AREAS[t.area] || {}).label || t.area) + "</span>" +
          '<span class="ga-tk__pill">' + esc(t.section || "") + "</span>" +
          '<span class="ga-tk__pill is-admin">' + esc(t.created_name || "?") + "</span></div></div>";
      }).join("") : '<p class="cp-hint">' + (all.length ? "Nichts gefunden." : "Noch keine Tickets.") + "</p>");
  }
  function tkCopy(text) {
    function done() { if (host.toast) host.toast("Kopiert"); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { GoDialog.prompt("Kopieren", text); });
    } else GoDialog.prompt("Kopieren", text);
  }
  function ticketAction(t) {
    var act = t.getAttribute("data-gt");
    var id = Number(t.getAttribute("data-gt-id"));
    var tk = (Array.isArray(st.tickets) ? st.tickets : []).filter(function (x) { return x.id === id; })[0];
    if (act === "new") { st.tkNew = true; paint(); return; }
    if (act === "shot" && tk) { tkAddShot(tk); return; }
    if (act === "shots" && tk) { tkViewer(tk); return; }
    /* × an der Vorschau: ein Bild direkt entfernen, bei mehreren die große Ansicht mit „Entfernen“ */
    if (act === "shotdel" && tk) {
      if (tkImgs(tk).length > 1) { tkViewer(tk); return; }
      GoDialog.confirm("Screenshot entfernen?", { ok: "Entfernen", cancel: "Abbrechen" }).then(function (yes) { if (yes) tkSaveShots(tk, []); });
      return;
    }
    if (act === "formshotdel" && st.tkDraft) {
      st.tkDraft.body = (document.getElementById("gt-body") || {}).value || st.tkDraft.body;
      (st.tkDraft.images || []).splice(Number(t.getAttribute("data-i")), 1);
      paint();
      return;
    }
    if (act === "formshot" && st.tkDraft) {
      st.tkDraft.body = (document.getElementById("gt-body") || {}).value || st.tkDraft.body;
      pickPhoto(function (url) { if (!st || !st.tkDraft) return; st.tkDraft.images = (st.tkDraft.images || []).concat([url]); paint(); });
      return;
    }
    if (act === "cancel") { st.tkNew = false; st.tkDraft = null; paint(); return; }
    if (act === "copy" && tk) { tkCopy(tkText(tk)); return; }
    if (act === "copyall") {
      var f = nfOf("tickets");
      var open = st.tickets.filter(function (x) { return x.status !== "erledigt" && (!f.area || x.area === f.area) && (!f.section || x.section === f.section) && (!f.status || x.status === f.status) && (!f.who || x.created_name === f.who); });
      tkCopy(open.slice().reverse().map(tkText).join("\n\n"));
      return;
    }
    if (act === "del" && tk) {
      GoDialog.confirm("Ticket #" + tk.id + " löschen?", { ok: "Löschen", cancel: "Abbrechen" }).then(function (yes) {
        if (!yes) return;
        host.rest("go_tickets?id=eq." + tk.id, { method: "DELETE", prefer: "return=minimal" }).then(loadTickets)
          .catch(function () { GoDialog.alert("Löschen ging nicht."); });
      });
      return;
    }
    if (act === "save") {
      var d = st.tkDraft;
      d.body = (document.getElementById("gt-body") || {}).value || "";
      if (!d.body.trim()) { GoDialog.alert("Bitte den Wunsch eintragen."); return; }
      var mine = (st.accounts || []).filter(function (a) { return String(a.account_id) === String(me()); })[0] || {};
      var acc = host.sessionAccount || null;
      var name = String((acc && acc.name) || mine.name || "").split(" ")[0];
      host.rest("go_tickets", { method: "POST", prefer: "return=minimal", body: Object.assign({
        created_by: me(), created_name: name, area: d.area, section: d.section, sub: d.sub, body: d.body.trim()
      }, (d.images || []).length ? { images: d.images } : {}) }).then(function () { st.tkNew = false; st.tkDraft = null; if (host.toast) host.toast("Ticket gespeichert"); return loadTickets(); })
        .catch(function () { GoDialog.alert("Speichern ging nicht (go-admin-tickets.sql ausgeführt?)"); });
    }
  }

  /* ---------- Analyse: Nutzungsverhalten je Nutzer (go-usage.sql, go-usage-admin.sql) ----------
     Tabelle wie im Editor, darüber Zeitraum, Labels, Filter und Sortierung wie in Notion (gemerkt pro Gerät). */
  var AN_LABELS = ["Circle-User", "Coaching-User", "Plan-User", "Chat-User", "PT-User"];
  var AN_LABEL_INFO = {
    "Circle-User": "Circle in der App, Circle-Stempelkarte oder Zusage zu Circle-Termin (60 T)",
    "Coaching-User": "Coach-Status und setzt Termine im Kalender (30 T)",
    "Plan-User": "aktiver Wochenplan und mind. 3 abgehakte Plan-Events (30 T)",
    "Chat-User": "mind. 5 Nachrichten: Posts, Kommentare, Community (30 T)",
    "PT-User": "hat einen Coach gewählt und einen Termin gebucht"
  };
  /* [Schlüssel, Spalte, Typ] Typ: text | num | date | list */
  var AN_COLS = [
    ["name", "Nutzer", "text"], ["labels", "Labels", "list"], ["sessions", "Sitzungen", "num"], ["minutes", "Zeit", "num"],
    ["avg", "Ø Sitzung", "num"], ["last", "Letzte Sitzung", "date"], ["top", "Top-Sektion", "text"], ["actions", "Aktionen", "num"],
    ["done", "Abgehakt 30 T", "num"], ["chat", "Nachrichten 30 T", "num"], ["coachev", "Termine gesetzt 30 T", "num"],
    ["plan", "Wochenplan", "text"], ["fb", "Feedback", "text"], ["fbtext", "Letztes Feedback", "text"], ["device", "Gerät", "text"]
  ];
  var AN_OPS = {
    text: [["has", "enthält"], ["not", "enthält nicht"], ["empty", "ist leer"], ["full", "ist nicht leer"]],
    list: [["has", "enthält"], ["not", "enthält nicht"], ["empty", "ist leer"], ["full", "ist nicht leer"]],
    num: [["gte", "≥"], ["lte", "≤"], ["eq", "="]],
    date: [["within", "in den letzten … Tagen"], ["older", "älter als … Tage"], ["empty", "ist leer"], ["full", "ist nicht leer"]]
  };
  function anCol(k) { return AN_COLS.filter(function (c) { return c[0] === k; })[0] || AN_COLS[0]; }
  function anState() {
    if (st.an) return st.an;
    var an = { days: 30, rows: null, f: [], s: [{ k: "minutes", d: "desc" }], fOpen: false, sOpen: false };
    try {
      var x = JSON.parse(localStorage.getItem(prefKey("analyse")) || "null");
      if (x && typeof x === "object") { if (x.days != null) an.days = x.days; if (Array.isArray(x.f)) an.f = x.f; if (Array.isArray(x.s)) an.s = x.s; }
    } catch (e) {}
    return (st.an = an);
  }
  function anSave() {
    var an = anState();
    try { localStorage.setItem(prefKey("analyse"), JSON.stringify({ days: an.days, f: an.f, s: an.s })); } catch (e) {}
  }
  function anLoad() {
    var an = anState();
    an.rows = "loading";
    return host.rest("rpc/go_admin_usage", { method: "POST", body: { p_days: an.days || 0 } })
      .then(function (r) { an.rows = r || []; if (st.tab === "analyse") paint(); })
      .catch(function () { an.rows = "error"; if (st.tab === "analyse") paint(); });
  }
  function anMin(sec) { return Math.round((Number(sec) || 0) / 6) / 10; }
  /* Anzeige: Zeit 00:00:00 Std, Ø Sitzung 00:00 min (Filter rechnen weiter in Minuten) */
  function an2(n) { return (n < 10 ? "0" : "") + n; }
  function anHms(sec) { sec = Math.round(Number(sec) || 0); return an2(Math.floor(sec / 3600)) + ":" + an2(Math.floor(sec % 3600 / 60)) + ":" + an2(sec % 60) + " Std"; }
  function anMs(sec) { sec = Math.round(Number(sec) || 0); return an2(Math.floor(sec / 60)) + ":" + an2(sec % 60) + " min"; }
  function anVal(r, k) {
    if (k === "name") return String(r.name || "");
    if (k === "labels") return r.labels || [];
    if (k === "sessions") return Number(r.sessions) || 0;
    if (k === "minutes") return anMin(r.seconds);
    if (k === "avg") return r.sessions ? anMin((Number(r.seconds) || 0) / r.sessions) : 0;
    if (k === "last") return r.last_at || "";
    if (k === "top") return String(r.top_section || "");
    if (k === "actions") return Number(r.actions) || 0;
    if (k === "done") return Number(r.done_30) || 0;
    if (k === "chat") return Number(r.chat_30) || 0;
    if (k === "coachev") return Number(r.coach_events_30) || 0;
    if (k === "plan") return String(r.plan || "");
    if (k === "fb") {
      return [[r.fb_ja, "ja"], [r.fb_nein, "nein"], [r.fb_vielleicht, "vielleicht"]].filter(function (x) { return x[0]; })
        .map(function (x) { return x[0] + "× " + x[1]; }).join(" · ");
    }
    if (k === "fbtext") return String(r.fb_last || "");
    if (k === "device") return String(r.device || "");
    return "";
  }
  function anMatch(r) {
    return anState().f.every(function (f) {
      var c = anCol(f.k), v = anVal(r, f.k), want = String(f.v == null ? "" : f.v).trim();
      if (f.op === "empty") return c[2] === "list" ? !v.length : c[2] === "num" ? !v : !v;
      if (f.op === "full") return c[2] === "list" ? !!v.length : !!v;
      if (c[2] === "list") {
        if (!want) return true;
        var hit = v.indexOf(want) >= 0;
        return f.op === "not" ? !hit : hit;
      }
      if (c[2] === "num") {
        if (want === "") return true;
        var n = Number(want.replace(",", "."));
        if (isNaN(n)) return true;
        return f.op === "lte" ? v <= n : f.op === "eq" ? v === n : v >= n;
      }
      if (c[2] === "date") {
        var d = Number(want);
        if (!want || isNaN(d)) return true;
        if (!v) return false;
        var age = (Date.now() - Date.parse(v)) / 864e5;
        return f.op === "older" ? age > d : age <= d;
      }
      if (!want) return true;
      var has = String(v).toLowerCase().indexOf(want.toLowerCase()) >= 0;
      return f.op === "not" ? !has : has;
    });
  }
  function anCompare(x, y) {
    var list = anState().s;
    for (var i = 0; i < list.length; i++) {
      var k = list[i].k, dir = list[i].d === "desc" ? -1 : 1, t = anCol(k)[2];
      var a = anVal(x, k), b = anVal(y, k);
      if (t === "list") { a = a.length; b = b.length; }
      var ea = a === "" || a == null, eb = b === "" || b == null;
      if (ea || eb) { if (ea !== eb) return ea ? 1 : -1; continue; }
      var c = typeof a === "number" ? a - b : String(a).localeCompare(String(b), "de", { numeric: true });
      if (c) return c * dir;
    }
    return String(x.name || "").localeCompare(String(y.name || ""), "de");
  }
  function anDirs(k) {
    var t = anCol(k)[2];
    if (t === "date") return [["asc", "alt → neu"], ["desc", "neu → alt"]];
    if (t === "num" || t === "list") return [["asc", "aufsteigend"], ["desc", "absteigend"]];
    return [["asc", "A → Z"], ["desc", "Z → A"]];
  }
  function anWhen(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", timeZone: "Europe/Berlin" }) + " " +
      d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
  }
  function anFilterPanel() {
    var an = anState();
    return '<div class="ga-uspanel ga-anpanel">' + (an.f.length ? "" : '<p class="ga-anempty">Noch kein Filter.</p>') +
      an.f.map(function (f, i) {
        var c = anCol(f.k), t = c[2], ops = AN_OPS[t];
        var needs = f.op !== "empty" && f.op !== "full";
        var val = !needs ? '<span></span>' : t === "list"
          ? '<select data-ga-anfv="' + i + '" aria-label="Wert"><option value="">–</option>' + AN_LABELS.map(function (l) {
              return '<option' + (f.v === l ? " selected" : "") + ">" + esc(l) + "</option>"; }).join("") + "</select>"
          : t === "text" && f.k === "top"
          ? '<select data-ga-anfv="' + i + '" aria-label="Wert"><option value="">–</option>' + ["Aktuell", "Kalender", "Community", "Plus", "Profil"].map(function (l) {
              return '<option' + (f.v === l ? " selected" : "") + ">" + l + "</option>"; }).join("") + "</select>"
          : '<input data-ga-anfv="' + i + '" aria-label="Wert" inputmode="' + (t === "text" ? "text" : "decimal") + '" placeholder="' + (t === "date" ? "Tage" : "Wert") + '" value="' + esc(f.v || "") + '" />';
        return '<div class="ga-usrow ga-anrow"><select data-ga-anfk="' + i + '" aria-label="Feld">' + AN_COLS.map(function (x) {
            return '<option value="' + x[0] + '"' + (x[0] === f.k ? " selected" : "") + ">" + esc(x[1]) + "</option>"; }).join("") + "</select>" +
          '<select data-ga-anfo="' + i + '" aria-label="Bedingung">' + ops.map(function (o) {
            return '<option value="' + o[0] + '"' + (o[0] === f.op ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select>" +
          val + '<button type="button" class="ga-usx" data-ga-an="fdel" data-i="' + i + '" aria-label="Filter entfernen">×</button></div>';
      }).join("") +
      '<button type="button" class="ga-link" data-ga-an="fadd">+ Filter hinzufügen</button>' +
      (an.f.length ? ' · <button type="button" class="ga-link" data-ga-an="fclear">Filter löschen</button>' : "") + "</div>";
  }
  function anSortPanel() {
    var list = anState().s;
    return '<div class="ga-uspanel">' + list.map(function (r, i) {
      return '<div class="ga-usrow"><span class="ga-usno">' + (i + 1) + "</span>" +
        '<select data-ga-ansk="' + i + '" aria-label="Feld">' + AN_COLS.map(function (u) {
          return '<option value="' + u[0] + '"' + (u[0] === r.k ? " selected" : "") + ">" + esc(u[1]) + "</option>"; }).join("") + "</select>" +
        '<select data-ga-ansd="' + i + '" aria-label="Richtung">' + anDirs(r.k).map(function (d) {
          return '<option value="' + d[0] + '"' + (d[0] === r.d ? " selected" : "") + ">" + d[1] + "</option>"; }).join("") + "</select>" +
        (i ? '<button type="button" class="ga-usx" data-ga-an="sup" data-i="' + i + '" aria-label="nach oben">↑</button>' : '<span class="ga-usx"></span>') +
        '<button type="button" class="ga-usx" data-ga-an="sdel" data-i="' + i + '" aria-label="Sortierung entfernen">×</button></div>';
    }).join("") +
      '<button type="button" class="ga-link" data-ga-an="sadd">+ Sortierung hinzufügen</button>' +
      (list.length ? ' · <button type="button" class="ga-link" data-ga-an="sclear">Sortierung löschen</button>' : "") + "</div>";
  }
  /* Test-Kennzahlen je Gruppe (go-test-kennzahlen.sql): diese Woche, Vorwoche in Klammern */
  function kpiBlock() {
    if (st.kpi === undefined) {
      st.kpi = "loading";
      host.rest("rpc/go_admin_test_kpis", { method: "POST", body: { p_weeks: 2 } })
        .then(function (r) { st.kpi = r || []; if (st.tab === "analyse") paint(); })
        .catch(function () { st.kpi = "error"; if (st.tab === "analyse") paint(); });
    }
    if (st.kpi === "loading") return "";
    if (st.kpi === "error") return '<p class="cp-hint">Test-Kennzahlen fehlen (go-test-kennzahlen.sql ausgeführt?).</p>';
    var by = {}, order = [];
    st.kpi.forEach(function (r) { if (!by[r.gruppe]) { by[r.gruppe] = []; order.push(r.gruppe); } by[r.gruppe].push(r); });
    function cell(a, b, k) {
      var v = a ? Number(a[k]) || 0 : 0, p = b ? Number(b[k]) || 0 : 0;
      return '<td class="num' + (v ? "" : " is-zero") + '">' + v + ' <span style="opacity:.5">(' + p + ")</span></td>";
    }
    var rows = order.map(function (g) {
      var a = by[g][0], b = by[g][1];
      return '<tr><td class="name">' + esc(g) + '</td><td class="num">' + (a ? a.mitglieder : 0) + "</td>" +
        cell(a, b, "aktiv") + cell(a, b, "starts") + cell(a, b, "minuten") + cell(a, b, "zusagen") + cell(a, b, "erledigt") + "</tr>";
    }).join("");
    return '<p class="ga-h3">Test · diese Woche (Vorwoche)</p><div class="ga-tblwrap"><table class="ga-tbl"><thead><tr>' +
      "<th>Gruppe</th><th>Mitglieder</th><th>Aktiv</th><th>App-Starts</th><th>Minuten</th><th>Zusagen</th><th>Erledigt</th>" +
      "</tr></thead><tbody>" + rows + "</tbody></table></div>";
  }
  function paintAnalyse() {
    var an = anState();
    if (an.rows === "error") return '<p class="cp-hint">Analyse nicht geladen. Sind go-usage.sql und go-usage-admin.sql in Supabase ausgeführt?</p>';
    if (!an.rows) { anLoad(); return '<p class="cp-hint">Lade…</p>'; }
    if (an.rows === "loading") return '<p class="cp-hint">Lade…</p>';
    var all = an.rows, rows = all.filter(anMatch).sort(anCompare);
    var funnel = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16l-6 7.5V19l-4-2v-4.5z"/></svg>';
    var sortIco = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16M3.5 16.5 7 20l3.5-3.5M17 20V4M13.5 7.5 17 4l3.5 3.5"/></svg>';
    var days = [[7, "7 Tage"], [30, "30 Tage"], [90, "90 Tage"], [0, "Alles"]];
    var tools = '<div class="ga-antools"><button type="button" class="ga-aninfo" data-ga-an="info" aria-label="Info zur Analyse">i</button><span class="ga-filters"><select data-ga-andays aria-label="Zeitraum" class="is-on">' + days.map(function (d) {
        return '<option value="' + d[0] + '"' + (Number(an.days) === d[0] ? " selected" : "") + ">" + d[1] + "</option>"; }).join("") + "</select></span>" +
      '<button type="button" class="ga-usbtn' + (an.fOpen ? " is-open" : "") + '" data-ga-an="ftoggle">' + funnel + "Filter" + (an.f.length ? " · " + an.f.length : "") + "</button>" +
      '<button type="button" class="ga-usbtn' + (an.sOpen ? " is-open" : "") + '" data-ga-an="stoggle">' + sortIco + "Sortieren nach" + (an.s.length ? " · " + an.s.length : "") + "</button></div>" +
      (an.fOpen ? anFilterPanel() : "") + (an.sOpen ? anSortPanel() : "");
    /* Labels: Anzahl in der gefilterten Liste, Tipp = Filter auf dieses Label */
    var chips = '<div class="ga-anchips">' + AN_LABELS.map(function (l) {
      var n = rows.filter(function (r) { return (r.labels || []).indexOf(l) >= 0; }).length;
      return '<button type="button" class="ga-anchip" data-ga-an="label" data-v="' + esc(l) + '" title="' + esc(AN_LABEL_INFO[l]) + '"><b>' + n + "</b> " + esc(l) + "</button>";
    }).join("") + "</div>";
    var active = rows.filter(function (r) { return r.sessions; });
    var secs = active.reduce(function (s, r) { return s + (Number(r.seconds) || 0); }, 0);
    var sess = active.reduce(function (s, r) { return s + (Number(r.sessions) || 0); }, 0);
    var sum = '<p class="ga-ucount">' + rows.length + " von " + all.length + " Nutzern · " + active.length + " mit Sitzung · " + sess + " Sitzungen · " +
      anHms(secs) + " gesamt" + (sess ? " · Ø " + anMs(secs / sess) + " je Sitzung" : "") + "</p>";
    var head = "<tr>" + AN_COLS.map(function (c) {
      return '<th class="' + (c[2] === "num" ? "num" : "") + '">' + esc(c[1]) + "</th>"; }).join("") + "</tr>";
    var body = rows.map(function (r) {
      return '<tr data-ga-log="' + esc(r.account_id) + '">' + AN_COLS.map(function (c) {
        var v = anVal(r, c[0]);
        if (c[0] === "labels") return '<td class="ga-anlabels">' + v.map(function (l) { return '<span class="ga-anlabel">' + esc(l.replace("-User", "")) + "</span>"; }).join("") + "</td>";
        if (c[0] === "last") return "<td>" + esc(anWhen(v)) + "</td>";
        if (c[0] === "minutes") return '<td class="num' + (v ? "" : " is-zero") + '">' + anHms(r.seconds) + "</td>";
        if (c[0] === "avg") return '<td class="num' + (v ? "" : " is-zero") + '">' + anMs(r.sessions ? (Number(r.seconds) || 0) / r.sessions : 0) + "</td>";
        if (c[2] === "num") return '<td class="num' + (v ? "" : " is-zero") + '">' + esc(String(v).replace(".", ",")) + "</td>";
        return '<td class="' + (c[0] === "name" ? "name" : "") + '">' + esc(v) + "</td>";
      }).join("") + "</tr>";
    }).join("");
    return kpiBlock() + tools + chips + sum +
      '<div class="ga-tblwrap"><table class="ga-tbl"><thead>' + head + "</thead><tbody>" +
      (body || '<tr><td colspan="' + AN_COLS.length + '" class="ga-anempty">Keine Nutzer für diesen Filter.</td></tr>') + "</tbody></table></div>";
  }
  /* Info (links in der Kopfzeile): Labels und Lesehilfe */
  function anInfo() {
    var box = document.createElement("div");
    box.className = "ga-info";
    box.innerHTML = '<div class="ga-info__card" role="dialog" aria-modal="true"><p class="ga-info__name" style="text-align:center">Analyse</p>' +
      '<p class="ga-h3">Labels</p>' + AN_LABELS.map(function (l) {
        return '<p class="ga-logrow"><span><b>' + esc(l.replace("-User", "")) + "</b></span><span>" + esc(AN_LABEL_INFO[l]) + "</span></p>";
      }).join("") +
      '<p class="ga-h3">Lesen</p>' +
      '<p class="ga-logrow"><span><b>Zeitraum</b></span><span>gilt für Sitzungen, Zeit, Aktionen und Feedback. Labels und die Spalten mit „30 T“ immer letzte 30 Tage.</span></p>' +
      '<p class="ga-logrow"><span><b>Zeit</b></span><span>nur aktive Zeit, solange die App sichtbar ist, ohne Admin. Nach 30 min im Hintergrund neue Sitzung.</span></p>' +
      '<p class="ga-logrow"><span><b>Aktionen</b></span><span>angetippte Funktionen ohne Pille, Start und Admin. Top-Sektion: meiste Tipps außerhalb von Admin.</span></p>' +
      '<p class="ga-logrow"><span><b>Feedback</b></span><span>Dialog jede 20. Sitzung.</span></p>' +
      '<p class="ga-logrow"><span><b>Zeile</b></span><span>antippen: Logs der Person.</span></p>' +
      '<div class="ga-info__btns"><button type="button" class="is-quiet" data-gi-close="1">Schließen</button></div></div>';
    document.body.appendChild(box);
    box.addEventListener("click", function (e) { if (e.target === box || e.target.closest("[data-gi-close]")) box.remove(); });
  }
  function onAnalyse(t) {
    var an = anState(), act = t.getAttribute("data-ga-an"), i = parseInt(t.getAttribute("data-i"), 10);
    if (act === "info") { anInfo(); return; }
    if (act === "ftoggle") an.fOpen = !an.fOpen;
    else if (act === "stoggle") an.sOpen = !an.sOpen;
    else if (act === "fadd") an.f.push({ k: "labels", op: "has", v: "" });
    else if (act === "fdel") an.f.splice(i, 1);
    else if (act === "fclear") an.f = [];
    else if (act === "label") {
      var l = t.getAttribute("data-v");
      var hit = an.f.filter(function (f) { return f.k === "labels" && f.op === "has" && f.v === l; })[0];
      if (hit) an.f.splice(an.f.indexOf(hit), 1); else an.f.push({ k: "labels", op: "has", v: l });
    }
    else if (act === "sadd") {
      var used = an.s.map(function (r) { return r.k; });
      var nx = AN_COLS.filter(function (c) { return used.indexOf(c[0]) < 0; })[0];
      if (nx) an.s.push({ k: nx[0], d: nx[2] === "text" ? "asc" : "desc" });
    }
    else if (act === "sdel") an.s.splice(i, 1);
    else if (act === "sup" && i > 0) { var tmp = an.s[i - 1]; an.s[i - 1] = an.s[i]; an.s[i] = tmp; }
    else if (act === "sclear") an.s = [];
    anSave();
    paint();
  }
  function onAnalyseChange(el) {
    var an = anState();
    if (el.hasAttribute("data-ga-andays")) { an.days = Number(el.value) || 0; anSave(); anLoad(); paint(); return true; }
    var i;
    if (el.hasAttribute("data-ga-anfk")) {
      i = Number(el.getAttribute("data-ga-anfk"));
      if (an.f[i]) { an.f[i].k = el.value; an.f[i].op = AN_OPS[anCol(el.value)[2]][0][0]; an.f[i].v = ""; }
    } else if (el.hasAttribute("data-ga-anfo")) {
      i = Number(el.getAttribute("data-ga-anfo"));
      if (an.f[i]) an.f[i].op = el.value;
    } else if (el.hasAttribute("data-ga-anfv")) {
      i = Number(el.getAttribute("data-ga-anfv"));
      if (an.f[i]) an.f[i].v = el.value;
    } else if (el.hasAttribute("data-ga-ansk")) {
      i = Number(el.getAttribute("data-ga-ansk"));
      if (an.s[i]) { an.s[i].k = el.value; an.s[i].d = anCol(el.value)[2] === "text" ? "asc" : "desc"; }
    } else if (el.hasAttribute("data-ga-ansd")) {
      i = Number(el.getAttribute("data-ga-ansd"));
      if (an.s[i]) an.s[i].d = el.value;
    } else return false;
    anSave();
    paint();
    return true;
  }
  /* Logs einer Person (Pille „Logs“ unter Nutzer, Zeile in Analyse): Sitzungen mit Ereignissen und Feedback */
  function openUsageLog(id) {
    var a = (st.accounts || []).filter(function (x) { return String(x.account_id) === String(id); })[0] ||
      (Array.isArray((st.an || {}).rows) ? st.an.rows.filter(function (x) { return String(x.account_id) === String(id); })[0] : null) || {};
    var box = document.createElement("div");
    box.className = "ga-info ga-rec";
    box.innerHTML = '<div class="ga-info__card" role="dialog" aria-modal="true"><p class="ga-info__name" style="text-align:center">Logs · ' + esc(a.name || "") + '</p><div class="ga-log"><p class="cp-hint">Lade…</p></div>' +
      '<div class="ga-info__btns"><button type="button" class="is-quiet" data-gi-close="1">Schließen</button></div></div>';
    document.body.appendChild(box);
    box.addEventListener("click", function (e) { if (e.target === box || e.target.closest("[data-gi-close]")) box.remove(); });
    var list = box.querySelector(".ga-log");
    function hms(iso) { return new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Europe/Berlin" }); }
    function dur(s) { s = Number(s) || 0; return Math.floor(s / 60) + " min " + (s % 60) + " s"; }
    host.rest("rpc/go_admin_usage_log", { method: "POST", body: { p_account: id, p_limit: 1500 } }).then(function (rows) {
      rows = rows || [];
      if (!rows.length) { list.innerHTML = '<p class="cp-hint" style="text-align:center">Noch keine Logs.</p>'; return; }
      var bySes = {}, order = [];
      rows.forEach(function (r) {
        var k = r.session_id || "x";
        if (!bySes[k]) { bySes[k] = { head: null, items: [] }; order.push(k); }
        if (r.kind === "session") bySes[k].head = r; else bySes[k].items.push(r);
      });
      list.innerHTML = order.map(function (k) {
        var g = bySes[k], h = g.head;
        var items = g.items.slice().sort(function (x, y) { return String(x.at).localeCompare(String(y.at)); });
        var day = h ? new Date(h.at).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" }) : "";
        return '<div class="ga-logses"><p class="ga-loghead">' + (h ? esc(day + " · " + hms(h.at) + " · " + dur(h.seconds) + (h.device ? " · " + h.device : "")) : "Ohne Sitzung") + "</p>" +
          items.map(function (r) {
            if (r.kind === "feedback") return '<p class="ga-logrow is-fb"><span>' + esc(hms(r.at)) + "</span><span>Feedback: <b>" + esc(r.section || "ohne Antwort") + "</b>" + (r.action ? " · „" + esc(r.action) + "“" : "") + "</span></p>";
            return '<p class="ga-logrow"><span>' + esc(hms(r.at)) + "</span><span>" + esc(r.section || "") + " · " + esc(r.action || "") + "</span></p>";
          }).join("") + "</div>";
      }).join("");
    }).catch(function () { list.innerHTML = '<p class="cp-hint">Logs laden ging nicht (go-usage-admin.sql ausgeführt?).</p>'; });
  }

  var TABS = [
    { id: "news", label: "Nachrichten" },
    { id: "waitlist", label: "Warteliste" },
    { id: "reports", label: "Meldungen" },
    { id: "inspiration", label: "Freunde von Freunden" },
    { id: "wa", label: "Erinnerungen" },
    { id: "coaches", label: "Nutzer" },
    { id: "analyse", label: "Analyse" },
    { id: "editor", label: "Editor" },
    { id: "ex", label: "Social Media Links" },
    { id: "circles", label: "Circles" },
    { id: "places", label: "Orte" },
    { id: "alts", label: "Alternativen" },
    { id: "groups", label: "Gruppen" },
    { id: "tickets", label: "Tickets" }
  ];
  /* Desktop: Reiter in Dropdowns gebündelt, damit die Leiste nicht zu breit wird. Reihenfolge und Logik der Reiter bleiben wie in TABS. */
  var TAB_GROUPS = [
    { label: "Posteingang", ids: ["news", "wa", "tickets"] },
    { label: "Prüfen", ids: ["waitlist", "reports", "inspiration"] },
    { label: "Community", ids: ["coaches", "circles", "groups"] },
    { label: "Inhalte", ids: ["editor", "alts", "places", "ex"] },
    { label: "Analyse", ids: ["analyse"] }
  ];
  function tabById(id) { return TABS.filter(function (x) { return x.id === id; })[0]; }
  /* Markierung am Reiter: neuer Inhalt seit dem letzten Wechsel dorthin (je Gerät) */
  function tabSeenKey(id) { return "gogogo_admin_tab_seen_" + me() + "_" + id; }
  function tabSeen(id) {
    try {
      var v = localStorage.getItem(tabSeenKey(id));
      if (v == null && id !== "reports") { v = new Date().toISOString(); localStorage.setItem(tabSeenKey(id), v); }
      return v || "";
    } catch (e) { return ""; }
  }
  function markTabSeen(id) { try { localStorage.setItem(tabSeenKey(id), new Date().toISOString()); } catch (e) {} }
  function tabNewest(id) {
    var at = "";
    function take(x) { x = String(x || ""); if (x > at) at = x; }
    if (id === "news" && st.data) items(st.data).forEach(function (it) { take(it.at); });
    if (id === "reports" && Array.isArray(st.reports)) st.reports.forEach(function (r) { take(r.created_at); });
    if (id === "waitlist" && Array.isArray(st.wl)) st.wl.forEach(function (r) { take(r.created_at); });
    if (id === "tickets" && Array.isArray(st.tickets)) st.tickets.forEach(function (t) { take(t.created_at); });
    if (id === "inspiration" && Array.isArray(st.insp)) st.insp.forEach(function (r) { if (r.status === "eingereicht") take(r.updated_at); if (r.pending_at) take(r.pending_at); });
    return at;
  }
  function tabHasNew(id) {
    if (!st || st.tab === id) return false;
    var n = tabNewest(id);
    return !!n && n > tabSeen(id);
  }
  function tabLabel(id) {
    var t = TABS.filter(function (x) { return x.id === id; })[0];
    return t ? t.label : "Admin";
  }
  function paintMenu() {
    if (st && st.tabs) {
      var sep = '<span class="ga-tabsep" aria-hidden="true"></span>';
      st.tabs.innerHTML = '<button type="button" data-ga-close>Zurück zu Profil</button>' + TAB_GROUPS.map(function (g) {
        if (g.ids.length === 1) {
          var one = tabById(g.ids[0]);
          return sep + '<button type="button" data-ga-tab="' + one.id + '" class="' + (st.tab === one.id ? "is-on" : "") + (tabHasNew(one.id) ? " has-new" : "") + '">' + one.label + "</button>";
        }
        var active = g.ids.indexOf(st.tab) >= 0;
        var grpNew = g.ids.some(function (id) { return tabHasNew(id); });
        var inner = g.ids.map(function (id) {
          var t = tabById(id);
          return '<button type="button" data-ga-tab="' + id + '" class="' + (st.tab === id ? "is-on" : "") + (tabHasNew(id) ? " has-new" : "") + '">' + t.label + "</button>";
        }).join("");
        return sep + '<span class="ga-grp"><button type="button" data-ga-group="' + g.label + '" class="ga-grpbtn' + (active ? " is-on" : "") + (grpNew ? " has-new" : "") + '">' + g.label + ' <span class="ga-caret" aria-hidden="true">▾</span></button><span class="ga-grpmenu" hidden>' + inner + "</span></span>";
      }).join("");
    }
    if (!st || !st.menu) return;
    st.menu.innerHTML = TABS.map(function (t) {
      return '<button type="button" data-ga-tab="' + t.id + '" class="' + (st.tab === t.id ? "is-on" : "") + (tabHasNew(t.id) ? " has-new" : "") + '">' + t.label + "</button>";
    }).join("");
  }
  function paint() {
    if (!st) return;
    if (st.title) st.title.textContent = tabLabel(st.tab);
    markTabSeen(st.tab);
    paintMenu();
    if (st.error) {
      st.body.innerHTML = '<p class="cp-hint">' + esc(st.error) + "</p>";
      return;
    }
    var fa = document.activeElement, fq = fa && fa.getAttribute ? fa.getAttribute("data-ga-q") : null, fpos = fq ? fa.selectionStart : 0;
    st.body.innerHTML = st.tab === "waitlist" ? paintWaitlist() : st.tab === "inspiration" ? paintInspiration() : st.tab === "reports" ? paintReports() : st.tab === "news" ? paintNews() : st.tab === "wa" ? paintWa() : st.tab === "ex" ? paintEx() : st.tab === "circles" ? paintOrgs("circle") : st.tab === "places" ? paintPlaces() : st.tab === "alts" ? paintAlts() : st.tab === "groups" ? paintOrgs("group") : st.tab === "tickets" ? paintTickets() : st.tab === "analyse" ? paintAnalyse() : paintCoaches();
    if (fq) {
      var back = st.body.querySelector('[data-ga-q="' + fq + '"]');
      if (back) { back.focus(); try { back.setSelectionRange(fpos, fpos); } catch (e) {} }
    }
  }
  document.addEventListener("input", function (e) {
    var k = e.target && e.target.getAttribute ? e.target.getAttribute("data-ga-q") : null;
    if (!k || !st) return;
    var parts = k.split("|");
    qOf(parts[0])[parts[1]] = e.target.value;
    paint();
  });

  /* ---------- Ziele der Nutzer (go_accounts.training_goal, mehrere mit Komma) ---------- */
  var GOAL_OPTIONS = ["Gesund laufen", "Rücken stärken", "Gesund bleiben", "Abnehmen", "Muskeln erhalten", "Gelenke schonen", "Hybrid Athlet"];
  /* st.goals = Ziel der Person (training_goal), st.coachGoals = ergänzte Ziele (coach_goals, go-admin-nutzer.sql) */
  function splitGoals(v) {
    return String(v || "").split(/\s*,\s*/).map(function (x) { return x.trim(); }).filter(Boolean);
  }
  function goalText(id) {
    var own = splitGoals(st.goals && st.goals[id]);
    var extra = splitGoals(st.coachGoals && st.coachGoals[id]).filter(function (g) { return own.indexOf(g) < 0; });
    return own.concat(extra).join(" · ");
  }
  function loadGoals() {
    st.goals = {};
    st.coachGoals = {};
    var ids = (st.accounts || []).map(function (a) { return a.account_id; }).filter(Boolean);
    if (!ids.length) return;
    host.rest("go_accounts?id=in.(" + ids.join(",") + ")&select=id,training_goal")
      .then(function (rows) {
        if (!st) return;
        (rows || []).forEach(function (r) { if (r.training_goal) st.goals[String(r.id)] = r.training_goal; });
        if (st.tab === "coaches") paint();
      })
      .catch(function () {});
    host.rest("go_accounts?id=in.(" + ids.join(",") + ")&select=id,coach_goals")
      .then(function (rows) {
        if (!st) return;
        st.noCoachGoals = false;
        (rows || []).forEach(function (r) { if (r.coach_goals) st.coachGoals[String(r.id)] = r.coach_goals; });
        if (st.tab === "coaches") paint();
      })
      .catch(function () { if (st) st.noCoachGoals = true; });
  }
  function editGoal(id, after) {
    if (!global.GoDialog) return;
    if (st.noCoachGoals) { GoDialog.alert("Ziele ergänzen braucht go-admin-nutzer.sql in Supabase."); return; }
    var person = (st.accounts || []).filter(function (a) { return String(a.account_id) === String(id); })[0];
    var theirs = splitGoals(st.goals && st.goals[id]);
    var cur = splitGoals(st.coachGoals && st.coachGoals[id]);
    var opts = GOAL_OPTIONS.concat(cur.filter(function (c) { return GOAL_OPTIONS.indexOf(c) < 0; }))
      .filter(function (o) { return theirs.indexOf(o) < 0; });
    var own = { label: "Eigenes Ziel …", value: "__own" };
    GoDialog.pick("Ziele ergänzen für " + ((person && person.name) || "diese Person") + (theirs.length ? "\nEigenes Ziel: " + theirs.join(", ") : ""),
      opts.map(function (o) { return { label: o, value: o, checked: cur.indexOf(o) >= 0 }; }).concat([own]), { ok: "Speichern" })
      .then(function (vals) {
        if (vals == null) return null;
        var list = vals.filter(function (v) { return v !== "__own"; });
        if (vals.indexOf("__own") < 0) return list;
        return GoDialog.prompt("Eigenes Ziel", "", { ok: "Hinzufügen" }).then(function (t) {
          t = String(t || "").trim();
          if (t) list.push(t.slice(0, 60));
          return list;
        });
      })
      .then(function (list) {
        if (list == null) return;
        var val = list.join(", ") || null;
        return host.rest("go_accounts?id=eq." + encodeURIComponent(id), { method: "PATCH", prefer: "return=minimal", body: { coach_goals: val } })
          .then(function () {
            if (!st) return;
            if (val) st.coachGoals[String(id)] = val; else delete st.coachGoals[String(id)];
            paint();
            if (after) after();
          })
          .catch(function (err) {
            var m = String((err && err.message) || "");
            if (/coach_goals/.test(m)) GoDialog.alert("Ziele ergänzen braucht go-admin-nutzer.sql in Supabase.");
            else if (host.toast) host.toast("Ziel nicht gespeichert");
          });
      });
  }

  /* ---------- Erinnerungen: WhatsApp 19 Uhr als Checkliste ---------- */
  function berlinToday() {
    return new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  }
  function hhmm(at) {
    var d = new Date(at);
    return isNaN(d.getTime()) ? "" : d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
  }
  function waNumber(phone) {
    var d = String(phone || "").replace(/[^0-9+]/g, "");
    if (d.indexOf("+") === 0) return d.slice(1);
    if (d.indexOf("00") === 0) return d.slice(2);
    if (d.indexOf("0") === 0) return "49" + d.slice(1);
    return d;
  }
  /* WhatsApp am Abend: erinnert, dass man noch was macht oder das Gemachte abhakt.
   * Text nach Lage: heute (offen / erledigt / beides / nichts) × morgen (geplant / nichts) × Serie (ab 4 Tagen).
   *                   | morgen geplant                              | morgen nichts
   *  heute offen       | offene Events nennen (machen oder abhaken)  | dito + morgen planen
   *  heute erledigt    | loben (Serie wertschätzen), morgen nennen   | loben + morgen planen
   *  erledigt + offen  | loben, Offenes nennen, morgen nennen        | loben, Offenes nennen, morgen planen
   *  heute nichts      | Gemachtes eintragen, morgen nennen          | Gemachtes eintragen + morgen planen
   * Schritte sind speziell: „Hast Du schon 5.000 Schritte gemacht? Setz den Haken :)“
   */
  function waTitle(e) {
    return String((e && e.title) || "Training").replace(/^\s*[>≥]\s*/, "").trim();
  }
  function isSteps(e) { return /schritte/i.test(String((e && e.title) || "")); }
  function andList(arr) {
    return arr.length < 2 ? arr.join("") : arr.slice(0, -1).join(", ") + " und " + arr[arr.length - 1];
  }
  /* kurz = true, wenn viel zusammenkommt (mehrere offene Punkte, dazu Erledigtes oder Serie): etwas knapper formulieren */
  function openText(open, kurz) {
    var steps = open.filter(isSteps), other = open.filter(function (e) { return !isSteps(e); });
    var out = [];
    if (other.length) {
      out.push(andList(other.map(waTitle)) + (other.length > 1 ? " stehen" : " steht") + " heute noch an. " +
        (kurz ? "Schon gemacht? Dann abhaken!" : "Schon gemacht? Dann hak " + (other.length > 1 ? "sie" : "es") + " ab. Sonst: Du schaffst das noch!"));
    }
    steps.forEach(function (e) { out.push((kurz ? waTitle(e) + " geschafft?" : "Hast Du schon " + waTitle(e) + " gemacht?") + " Setz den Haken :)"); });
    return out.join(" ");
  }
  function waText(r) {
    var first = String(r.name || r.nickname || "").replace(/^@/, "").trim().split(" ")[0];
    var today = r.today || [];
    var open = today.filter(function (e) { return e.status === "geplant"; });
    var done = today.filter(function (e) { return e.status === "erledigt"; });
    var next = (r.tomorrow || [])[0];
    var streak = Number(r.streak) || 0;
    var big = streak >= 4;
    var morgen = next ? waTitle(next) + (hhmm(next.at) ? " um " + hhmm(next.at) : "") : "";
    var doneTxt = andList(done.map(waTitle));
    var parts = [];
    var kurz = open.length + (done.length ? 1 : 0) + (big ? 1 : 0) >= 3;
    if (done.length && !open.length) {
      if (big && next) parts.push(streak + " Tage in Folge, das ist richtig stark! " + doneTxt + " heute erledigt und morgen schon " + morgen + " am Start. Genau so baust Du Dir Deine Routine.");
      else if (big) parts.push(streak + " Tage in Folge, das ist richtig stark! " + doneTxt + " heute erledigt. Damit die Serie hält: Plan Dir gleich was für morgen ein.");
      else if (next) parts.push("Stark, " + doneTxt + " heute erledigt und morgen schon " + morgen + " am Start. Genau so!");
      else parts.push("Stark, " + doneTxt + " heute erledigt! Für morgen ist noch nichts geplant. Trag Dir gleich was ein, dann bleibst Du dran.");
    } else if (done.length && open.length) {
      parts.push((big ? streak + " Tage in Folge, stark! " : "Stark, ") + doneTxt + " hast Du heute schon erledigt.");
      parts.push(openText(open, kurz));
      parts.push(next ? (kurz ? "Morgen: " + morgen + "." : "Morgen geht es mit " + morgen + " weiter.") : (kurz ? "Morgen ist noch frei, plan Dir was ein." : "Für morgen ist noch nichts geplant. Trag Dir gleich was ein."));
    } else if (open.length) {
      parts.push(openText(open, kurz));
      parts.push(next ? (kurz ? "Morgen: " + morgen + "." : "Morgen geht es mit " + morgen + " weiter.") : (kurz ? "Morgen ist noch frei, plan Dir was ein." : "Für morgen ist noch nichts geplant. Trag Dir gleich was ein."));
      if (big) parts.push(kurz ? "Halt Deine Serie von " + streak + " Tagen!" : "Deine Serie steht bei " + streak + " Tagen, die willst Du halten.");
    } else if (next) {
      parts.push("Heute schon was gemacht? Dann trag es in gogogo ein und setz den Haken. Morgen hast Du " + morgen + " geplant, viel Spaß dabei!");
    } else {
      parts.push("Heute schon was gemacht? Dann trag es in gogogo ein und setz den Haken. Für morgen steht noch nichts an, plan Dir gleich was ein, auch kurz zählt.");
    }
    return "Hi " + first + "! " + parts.join(" ") + " Herzliche Grüße, Joscha. gogogo!";
  }
  function loadWa() {
    st.wa = null;
    return host.rest("rpc/go_admin_wa_list", { method: "POST", body: { p_day: berlinToday() } })
      .then(function (rows) {
        if (!st) return;
        st.wa = rows || [];
        paint();
        /* Serie je Person (go_streak_days), danach Texte neu */
        Promise.all(st.wa.map(function (r) {
          return host.rest("rpc/go_streak_days", { method: "POST", body: { p_user_id: r.account_id } })
            .then(function (n) { r.streak = Number(n) || 0; })
            .catch(function () {});
        })).then(function () { if (st && st.tab === "wa") paint(); });
      })
      .catch(function () { if (st) { st.wa = "error"; paint(); } });
  }
  function paintWa() {
    if (st.wa === "error") return '<p class="cp-hint">Liste nicht geladen. Ist go-wa-reminder.sql in Supabase ausgeführt?</p>';
    if (!st.wa) { loadWa(); return '<p class="cp-hint">Lade…</p>'; }
    var done = st.wa.filter(function (r) { return r.sent_at; }).length;
    var head = '<p class="cp-hint">Heute 19 Uhr · ' + done + " von " + st.wa.length + " erinnert. Tipp auf WhatsApp öffnet den Text, danach ist die Person abgehakt.</p>";
    if (!st.wa.length) return head + '<p class="cp-hint">Noch niemand hat die Erinnerung in den Einstellungen eingeschaltet.</p>';
    if (!st.coachInfo) loadCoachInfo();
    var rows = st.wa.filter(function (r) { return qMatch("wa", r.account_id, r.name); });
    return head + searchBar("wa") + (rows.length ? "" : '<p class="cp-hint">Nichts gefunden.</p>') + rows.map(function (r) {
      var text = waText(r);
      var href = "https://wa.me/" + waNumber(r.phone) + "?text=" + encodeURIComponent(text);
      return '<div class="ga-item' + (r.sent_at ? " is-sent" : "") + '">' + face(r) +
        '<div class="ga-copy"><p><b>' + esc(r.name || "?") + "</b>" + (r.sent_at ? " ✓" : "") + "</p>" +
        '<span class="ga-msg">' + esc(text) + "</span></div>" +
        '<a class="ga-wa" href="' + esc(href) + '" target="_blank" rel="noopener" data-ga-wa="' + esc(r.account_id) + '">WhatsApp</a></div>';
    }).join("");
  }
  function markWa(id) {
    var row = (st.wa || []).filter(function (r) { return String(r.account_id) === String(id); })[0];
    if (row) row.sent_at = new Date().toISOString();
    host.rest("go_wa_reminder_log", {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=minimal",
      body: { account_id: id, day: berlinToday(), sent_by: me(), sent_at: new Date().toISOString() }
    }).catch(function () {});
    setTimeout(paint, 300);
  }

  /* ---------- Eingereichte Übungen (go-uebung-einreichen.sql) ---------- */
  function loadEx() {
    st.ex = null;
    return host.rest("go_exercise_submissions?done_at=is.null&select=id,account_id,name,note,created_at&order=created_at.desc&limit=100")
      .then(function (rows) {
        rows = rows || [];
        var ids = rows.map(function (r) { return r.account_id; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; });
        if (!ids.length) return { rows: rows, names: {} };
        return host.rest("go_accounts?id=in.(" + ids.join(",") + ")&select=id,name")
          .catch(function () { return []; })
          .then(function (acc) {
            var names = {};
            (acc || []).forEach(function (a) { names[a.id] = a.name; });
            return { rows: rows, names: names };
          });
      })
      .then(function (res) { if (st) { st.ex = res; paint(); } })
      .catch(function () { if (st) { st.ex = "error"; paint(); } });
  }
  /* Fotos und Video-Links von Nutzern zu Übungen (go-exercise-media-review.sql): freigeben oder ablehnen */
  function loadMedia() {
    st.media = "loading";
    return host.rest("go_exercise_links_ranked?approved_at=is.null&select=id,name,url,added_by_name,created_at&order=created_at.desc&limit=100")
      .then(function (rows) { if (st) { st.media = rows || []; paint(); } })
      .catch(function () { if (st) { st.media = "error"; paint(); } });
  }
  function paintMedia() {
    if (st.media === "error") return '<p class="cp-hint">Fotos und Videos: go-exercise-media-review.sql fehlt noch.</p>';
    if (!st.media) { loadMedia(); return ""; }
    if (st.media === "loading") return "";
    if (!st.media.length) return '<h3 class="ga-h3">Fotos und Videos von Nutzern</h3><p class="cp-hint">Nichts offen.</p>';
    return '<h3 class="ga-h3">Fotos und Videos von Nutzern</h3>' + st.media.map(function (r) {
      var info = global.GoExMedia ? GoExMedia.parse(r.url) : null;
      var thumb = info && (info.kind === "img" ? info.url : info.thumb);
      return '<div class="ga-item" data-ga-media="' + esc(r.id) + '" style="cursor:pointer">' +
        (thumb ? '<img class="ga-face" style="border-radius:10px" src="' + esc(thumb) + '" alt="" />' : '<span class="ga-face">▶</span>') +
        '<div class="ga-copy"><p><b>' + esc(r.name) + '</b><span class="ga-new">' + (info && info.kind === "img" ? "Foto" : "Video") + "</span></p>" +
        '<span class="ga-msg">' + esc(r.added_by_name || "?") + "</span>" +
        '<span class="ga-when">' + esc(when(r.created_at)) + "</span></div></div>";
    }).join("");
  }
  function decideMedia(id) {
    var row = (Array.isArray(st.media) ? st.media : []).filter(function (r) { return String(r.id) === String(id); })[0];
    if (!row || !global.GoDialog) return;
    GoDialog.choose(row.name, [
      { label: "Ansehen", value: "view" },
      { label: "Freigeben", value: "ok" },
      { label: "Ablehnen", value: "drop" }
    ]).then(function (v) {
      if (v === "view") { if (global.GoExMedia) GoExMedia.open(row.name, row.url); return; }
      if (!v) return;
      var req = v === "ok"
        ? host.rest("go_exercise_links?id=eq." + encodeURIComponent(row.id), { method: "PATCH", prefer: "return=minimal", body: { approved_at: new Date().toISOString(), approved_by: me() } })
        : host.rest("go_exercise_links?id=eq." + encodeURIComponent(row.id), { method: "DELETE", prefer: "return=minimal" });
      req.then(function () {
        st.media = st.media.filter(function (r) { return String(r.id) !== String(row.id); });
        paint();
        if (host.toast) host.toast(v === "ok" ? "Freigegeben" : "Abgelehnt");
        if (global.GoExMedia && GoExMedia.reload) GoExMedia.reload();
      }).catch(function () { if (host.toast) host.toast("Ging gerade nicht"); });
    });
  }
  function paintEx() {
    return paintMedia() + '<h3 class="ga-h3">Neue Übungen</h3>' + paintExSubs();
  }
  function paintExSubs() {
    if (st.ex === "error") return '<p class="cp-hint">Liste nicht geladen. Ist go-uebung-einreichen.sql in Supabase ausgeführt?</p>';
    if (!st.ex) { loadEx(); return '<p class="cp-hint">Lade…</p>'; }
    if (!st.ex.rows.length) return '<p class="cp-hint">Keine offenen Einreichungen. Nutzer reichen unter Plus → Videos Übungen ein.</p>';
    return '<p class="cp-hint">Tipp auf eine Einreichung: in die Liste aufnehmen oder ablehnen.</p>' + st.ex.rows.map(function (r) {
      return '<div class="ga-item" data-ga-sub="' + esc(r.id) + '" style="cursor:pointer"><div class="ga-copy"><p><b>' + esc(r.name) + '</b><span class="ga-new">neu</span></p>' +
        '<span class="ga-msg">' + esc(st.ex.names[r.account_id] || "?") +
        (r.note ? (/^https?:\/\//.test(r.note)
          ? ' · <a href="' + esc(r.note) + '" target="_blank" rel="noopener">Video ansehen</a>'
          : " · " + esc(r.note)) : "") + "</span>" +
        '<span class="ga-when">' + esc(when(r.created_at)) + "</span></div></div>";
    }).join("");
  }
  function nameKey(n) { return String(n || "").trim().toLowerCase().replace(/\s+/g, " "); }
  function decideSub(id) {
    var row = ((st.ex && st.ex.rows) || []).filter(function (r) { return String(r.id) === String(id); })[0];
    if (!row || !global.GoDialog) return;
    GoDialog.choose(row.name, [
      { label: "In Liste aufnehmen", value: "take" },
      { label: "Ablehnen", value: "drop" }
    ]).then(function (v) {
      if (v === "take") acceptSub(row);
      else if (v === "drop") rejectSub(row);
    });
  }
  function dropRow(row) {
    if (!st || !st.ex) return;
    st.ex.rows = st.ex.rows.filter(function (r) { return String(r.id) !== String(row.id); });
    paint();
  }
  function acceptSub(row) {
    var key = nameKey(row.name);
    var url = /^https?:\/\//.test(String(row.note || "")) ? String(row.note).trim() : "";
    host.rest("go_exercise_catalog?on_conflict=name_key", {
      method: "POST", prefer: "resolution=ignore-duplicates,return=minimal",
      body: { name_key: key, name: String(row.name).trim(), created_by: me() }
    })
      .then(function () {
        if (!url) return null;
        return host.rest("go_exercise_media?on_conflict=name_key", {
          method: "POST", prefer: "resolution=merge-duplicates,return=minimal",
          body: { name_key: key, name: String(row.name).trim(), url: url, updated_by: me(), updated_at: new Date().toISOString() }
        });
      })
      .then(function () {
        return host.rest("go_exercise_submissions?id=eq." + encodeURIComponent(row.id), { method: "PATCH", prefer: "return=minimal", body: { done_at: new Date().toISOString() } });
      })
      .then(function () {
        dropRow(row);
        if (host.toast) host.toast("„" + row.name + "“ ist in der Liste");
      })
      .catch(function (err) {
        if (host.toast) host.toast("Aufnehmen ging nicht: " + String((err && err.message) || "").slice(0, 80));
      });
  }
  /* Ablehnen löscht die Einreichung (go-uebung-ablehnen.sql); ohne die Datei wird sie nur ausgeblendet */
  function rejectSub(row) {
    host.rest("go_exercise_submissions?id=eq." + encodeURIComponent(row.id), { method: "DELETE", prefer: "return=representation" })
      .then(function (gone) {
        if (gone && gone.length) return null;
        return host.rest("go_exercise_submissions?id=eq." + encodeURIComponent(row.id), { method: "PATCH", prefer: "return=minimal", body: { done_at: new Date().toISOString() } });
      })
      .then(function () { dropRow(row); if (host.toast) host.toast("Abgelehnt"); })
      .catch(function () { if (host.toast) host.toast("Ablehnen ging nicht"); });
  }

  /* Nutzer endgültig löschen (go-admin-delete-user.sql), zweimal bestätigen */
  var ADMIN_IDS = ["5f86ab1e-2043-4944-8196-1bec0c6b0130", "2d3ab029-0a5f-4388-8da7-52501a87dc8c"];
  function deleteAccount(btn) {
    var id = btn.getAttribute("data-ga-del");
    var person = (st.accounts || []).filter(function (a) { return String(a.account_id) === String(id); })[0];
    var name = (person && person.name) || "Diese Person";
    if (!global.GoDialog) return;
    if (btn.getAttribute("data-final") !== "1") {
      GoDialog.confirm(name + " löschen?", { body: "Das Konto kommt in den Papierkorb: unsichtbar für alle, Daten bleiben gespeichert. Wiederherstellen oder endgültig löschen unter Nutzer → Papierkorb.", ok: "In den Papierkorb", cancel: "Abbrechen" })
        .then(function (ok) {
          if (!ok) return;
          return host.rest("rpc/go_admin_trash_account", { method: "POST", body: { p_account: id, p_on: true } }).then(function (at) {
            if (person) person.deleted_at = at || new Date().toISOString();
            paint();
            if (host.toast) host.toast(name + " ist im Papierkorb");
          }).catch(function (err) {
            var m = String((err && err.message) || "");
            GoDialog.alert(/admin/.test(m) ? "Admins können nicht gelöscht werden." : /self/.test(m) ? "Dein eigenes Konto kannst Du hier nicht löschen." : "Löschen braucht go-nutzer-papierkorb.sql in Supabase.");
          });
        });
      return;
    }
    GoDialog.confirm(name + " endgültig löschen? Termine, Kommentare und Tracking sind danach weg.", { ok: "Endgültig löschen" })
      .then(function (ok) {
        if (!ok) return null;
        return GoDialog.prompt("Zum Bestätigen den Namen eingeben: " + name, "", { ok: "Endgültig löschen" });
      })
      .then(function (typed) {
        if (typed == null) return;
        if (String(typed).trim().toLowerCase() !== String(name).trim().toLowerCase()) {
          GoDialog.alert("Name stimmt nicht. Nichts gelöscht.");
          return;
        }
        btn.disabled = true;
        return host.rest("rpc/go_admin_delete_account", { method: "POST", body: { p_account: id } })
          .then(function () {
            st.accounts = (st.accounts || []).filter(function (a) { return String(a.account_id) !== String(id); });
            paint();
            if (host.toast) host.toast(name + " gelöscht");
          })
          .catch(function (err) {
            btn.disabled = false;
            var m = String((err && err.message) || "");
            GoDialog.alert(/Papierkorb/.test(m) ? "Erst in den Papierkorb legen, dann endgültig löschen." : /go_admin_delete_account|function/.test(m) ? "Löschen braucht go-admin-delete-user.sql in Supabase." : "Löschen ging nicht: " + m.slice(0, 120));
          });
      });
  }

  function setCoach(btn) {
    var id = btn.getAttribute("data-ga-coach");
    var on = btn.getAttribute("data-on") !== "1";
    var person = (st.accounts || []).filter(function (a) { return String(a.account_id) === String(id); })[0];
    var ask = global.GoDialog
      ? GoDialog.confirm(on ? (person ? person.name : "Diese Person") + " als Coach freischalten?" : "Coach-Rolle entziehen?", { ok: on ? "Freischalten" : "Entziehen" })
      : Promise.resolve(true);
    ask.then(function (ok) {
      if (!ok) return;
      btn.disabled = true;
      host.rest("rpc/go_admin_set_trainer", { method: "POST", body: { p_account: id, p_on: on } })
        .then(function () {
          if (person) person.is_trainer = on;
          paint();
          if (host.toast) host.toast(on ? "Als Coach freigeschaltet" : "Coach-Rolle entzogen");
        })
        .catch(function () {
          btn.disabled = false;
          if (host.toast) host.toast("Hat nicht geklappt (go-admin.sql ausgeführt?)");
        });
    });
  }

  /* Anfrage Coach: bestätigen = Coach freischalten, ablehnen = Anfrage entfernen (go-admin-nutzer.sql) */
  function requestCoach(id) {
    var person = (st.accounts || []).filter(function (a) { return String(a.account_id) === String(id); })[0];
    var name = (person && person.name) || "Diese Person";
    GoDialog.choose(name + " als Coach anlegen?", [
      { label: "Bestätigen", value: "yes" },
      { label: "Ablehnen", value: "no" }
    ]).then(function (v) {
      if (v === "yes") {
        host.rest("rpc/go_admin_set_trainer", { method: "POST", body: { p_account: id, p_on: true } })
          .then(function () {
            if (person) person.is_trainer = true;
            paint();
            if (host.toast) host.toast(name + " ist jetzt Coach");
          })
          .catch(function () { if (host.toast) host.toast("Hat nicht geklappt (go-admin.sql ausgeführt?)"); });
        return;
      }
      if (v !== "no") return;
      host.rest("rpc/go_admin_decline_coach", { method: "POST", body: { p_account: id } })
        .then(function () {
          if (st && st.data && st.data.bookings) {
            st.data.bookings = st.data.bookings.filter(function (b) {
              return !(b && b.type === "coach_offer" && String(b.account_id) === String(id));
            });
          }
          paint();
          if (host.toast) host.toast("Anfrage abgelehnt");
        })
        .catch(function (err) {
          var m = String((err && err.message) || "");
          GoDialog.alert(/go_admin_decline_coach|function/.test(m) ? "Ablehnen braucht go-admin-nutzer.sql in Supabase." : "Ablehnen ging nicht: " + m.slice(0, 120));
        });
    });
  }

  /* Infobox: alles, was die App über die Person weiß, ohne Überschriften */
  function dateDe(v) {
    var d = new Date(v);
    return isNaN(d.getTime()) ? "" : d.toLocaleDateString("de-DE", { day: "numeric", month: "numeric", year: "numeric", timeZone: "Europe/Berlin" });
  }
  function parseJson(v, fb) {
    if (typeof v === "string") { try { return JSON.parse(v); } catch (e) { return fb; } }
    return v == null ? fb : v;
  }
  function placeList(raw) {
    var arr = parseJson(raw, []);
    return (Array.isArray(arr) ? arr : []).map(function (x) { return x && typeof x === "object" ? x.name : x; }).filter(Boolean);
  }
  function socialHref(kind, v) {
    v = String(v || "").trim();
    if (!v) return "";
    if (/^https?:\/\//i.test(v)) return v;
    if (kind === "instagram") return "https://www.instagram.com/" + encodeURIComponent(v.replace(/^@/, "").replace(/^(www\.)?instagram\.com\//i, "").replace(/\/+$/, "")) + "/";
    if (/^(www\.)?linkedin\.com\//i.test(v)) return "https://" + v;
    return "https://www.linkedin.com/in/" + encodeURIComponent(v.replace(/^@/, "")) + "/";
  }
  /* Plan-Events ohne Uhrzeit (genau 12:00 UTC) nur mit Datum */
  function whenEv(at) {
    var d = new Date(at);
    if (isNaN(d.getTime())) return "";
    if (d.getUTCHours() === 12 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0) return when(at).split(" · ")[0];
    return when(at);
  }
  /* ---------- Neuer Nutzer: Feld wie die Profilansicht, Speichern legt das Konto an (Login mit Vorname + Login-Code) ---------- */
  function randDigits(n) { var s = ""; while (s.length < n) s += String(Math.floor(Math.random() * 10)); return s; }
  function freeValue(col, n) {
    var v = randDigits(n);
    if (n === 4 && v[0] === "0") v = "1" + v.slice(1);
    return host.rest("go_accounts?" + col + "=eq." + v + "&select=id&limit=1").then(function (r) { return r && r.length ? freeValue(col, n) : v; });
  }
  function openNew() {
    if (!st) return;
    var d = { photo: "", goals: [] };
    var coaches = (st.accounts || []).filter(isCoachAcc).map(function (a) { return [String(a.account_id), String(a.name || "Coach")]; });
    var box = document.createElement("div");
    box.className = "ga-info ga-newacc";
    document.body.appendChild(box);
    function field(id, label, type, ph, val) {
      return '<label class="ga-nf"><span>' + esc(label) + '</span><input id="' + id + '" type="' + (type || "text") + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : "") + ' value="' + esc(val || "") + '" autocomplete="off" /></label>';
    }
    function draw(code) {
      box.innerHTML = '<div class="ga-info__card" role="dialog" aria-modal="true">' +
        '<div class="ga-info__top"><div class="ga-photo">' + (d.photo ? '<img src="' + esc(d.photo) + '" alt="" />' : "<span>+</span>") +
        '<button type="button" class="ga-pen" data-gn="photo" aria-label="Foto">' + PEN + '</button></div><p class="ga-info__name">Neuer Nutzer</p></div>' +
        field("gn-first", "Vorname *", "text", "für den Login") + field("gn-last", "Nachname") +
        field("gn-nick", "Nickname", "text", "ohne @") +
        field("gn-code", "Login-Code *", "text", "4 Ziffern", code) +
        field("gn-phone", "Telefon / WhatsApp", "tel", "+49 …") + field("gn-mail", "E-Mail", "email") +
        '<label class="ga-nf"><span>Ziele</span><button type="button" class="ga-nf__pick" data-gn="goals">' + esc(d.goals.length ? d.goals.join(" · ") : "wählen") + "</button></label>" +
        '<label class="ga-nf"><span>Coach</span><select id="gn-coach"><option value="">ohne</option>' + coaches.map(function (c) { return '<option value="' + esc(c[0]) + '">' + esc(c[1]) + "</option>"; }).join("") + "</select></label>" +
        field("gn-places", "Orte", "text", "mit Komma trennen") +
        '<div class="ga-info__btns ga-newacc__btns"><button type="button" class="is-quiet" data-gn="cancel">Abbrechen</button><button type="button" class="is-dark" data-gn="save">Speichern</button></div></div>';
    }
    function keep() {
      ["gn-first", "gn-last", "gn-nick", "gn-code", "gn-phone", "gn-mail", "gn-places", "gn-coach"].forEach(function (k) { var el = document.getElementById(k); if (el) d[k] = el.value; });
    }
    function restore() {
      Object.keys(d).forEach(function (k) { var el = /^gn-/.test(k) && document.getElementById(k); if (el) el.value = d[k]; });
    }
    freeValue("invite_code", 4).catch(function () { return randDigits(4); }).then(function (code) { draw(code); });
    box.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[data-gn]") : null;
      if (e.target === box) { box.remove(); return; }
      if (!b) return;
      var act = b.getAttribute("data-gn");
      if (act === "cancel") { box.remove(); return; }
      if (act === "photo") { keep(); pickPhoto(function (url) { d.photo = url || ""; draw(d["gn-code"]); restore(); }); return; }
      if (act === "goals") {
        keep();
        GoDialog.pick("Ziele", GOAL_OPTIONS.map(function (g) { return { label: g, value: g, checked: d.goals.indexOf(g) >= 0 }; }), { ok: "Übernehmen", cancel: "Abbrechen" })
          .then(function (v) { if (v) d.goals = v; draw(d["gn-code"]); restore(); });
        return;
      }
      if (act === "save") {
        keep();
        var first = String(d["gn-first"] || "").trim(), last = String(d["gn-last"] || "").trim();
        var code = String(d["gn-code"] || "").replace(/\D/g, "");
        var nick = String(d["gn-nick"] || "").trim().replace(/^@/, "");
        var mail = String(d["gn-mail"] || "").trim(), phone = String(d["gn-phone"] || "").trim();
        if (!first) { GoDialog.alert("Bitte den Vornamen eintragen."); return; }
        if (code.length !== 4) { GoDialog.alert("Der Login-Code hat 4 Ziffern."); return; }
        var places = String(d["gn-places"] || "").split(",").map(function (x) { return x.trim(); }).filter(Boolean);
        b.disabled = true;
        /* Vorname + Code muss eindeutig sein, Nickname auch */
        Promise.all([
          host.rest("go_accounts?invite_code=eq." + code + "&select=name&limit=50"),
          nick ? host.rest("go_accounts?nickname=ilike." + encodeURIComponent(nick.replace(/[%_]/g, "\\$&")) + "&select=id&limit=1") : Promise.resolve([]),
          freeValue("serial_number", 8)
        ]).then(function (r) {
          var clash = (r[0] || []).some(function (x) { return String(x.name || "").split(" ")[0].toLowerCase() === first.toLowerCase(); });
          if (clash) { b.disabled = false; GoDialog.alert("Vorname und Login-Code gibt es schon. Bitte einen anderen Code."); return; }
          if ((r[1] || []).length) { b.disabled = false; GoDialog.alert("Den Nickname gibt es schon."); return; }
          var body = {
            name: (first + " " + last).trim(), invite_code: code, serial_number: r[2], phone: phone, whatsapp_phone: phone || null,
            nickname: nick || null, email: mail || null, about_me: mail ? JSON.stringify({ email: mail }) : null,
            training_goal: d.goals.join(", ") || null, trainer_id: d["gn-coach"] || null, workout_places: places, photo_url: d.photo || null
          };
          return host.rest("go_accounts", { method: "POST", prefer: "return=representation", body: body }).then(function (rows) {
            var acc = rows && rows[0];
            box.remove();
            return load().then(function (data) {
              st.data = data || {};
              st.accounts = (data && data.accounts) || [];
              st.coachInfo = null; st.extras = null; st.links = null;
              paint();
              if (acc && acc.id) openQr(String(acc.id), acc);
            });
          });
        }).catch(function (err) {
          b.disabled = false;
          GoDialog.alert("Anlegen ging nicht: " + String((err && err.message) || err).slice(0, 160));
        });
      }
    });
  }

  /* ---------- QR-Code als Login-Karte im Format der Stempelkarte: oben gogogo, mittig QR, unten Name und Nickname ---------- */
  var QR_LIB = "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";
  function loadQrLib() {
    if (global.QRCode) return Promise.resolve();
    return new Promise(function (res, rej) {
      var sc = document.createElement("script");
      sc.src = QR_LIB; sc.onload = res; sc.onerror = rej;
      document.head.appendChild(sc);
    });
  }
  function openQr(id, known) {
    var a = (st.accounts || []).filter(function (x) { return String(x.account_id) === String(id); })[0] || {};
    var job = host.rest("go_accounts?id=eq." + encodeURIComponent(id) + "&select=name,nickname,invite_code").then(function (r) { return (r && r[0]) || known || {}; });
    Promise.all([job, loadQrLib()]).then(function (r) {
      var acc = r[0];
      var first = String(acc.name || a.name || "").split(" ")[0];
      /* Login-Link: Login-Seite füllt Vorname und Code aus (login/index.html, ?n=&c=); QR entsteht im Browser */
      var url = location.origin + "/login/?n=" + encodeURIComponent(first) + "&c=" + encodeURIComponent(acc.invite_code || "");
      var box = document.createElement("div");
      box.className = "ga-info ga-qr";
      box.innerHTML = '<div class="ga-qrcard" role="dialog" aria-modal="true"><div class="ga-qrcard__brand">gogogo</div>' +
        '<div class="ga-qrcard__band"><div class="ga-qrcard__code"></div></div>' +
        '<div class="ga-qrcard__foot"><div class="ga-qrcard__name">' + esc(acc.name || a.name || "") + "</div>" +
        (acc.nickname ? '<div class="ga-qrcard__nick">@' + esc(acc.nickname) + "</div>" : "") +
        '<div class="ga-qrcard__code-line">Login-Code: ' + esc(acc.invite_code || "–") + "</div></div></div>";
      document.body.appendChild(box);
      new global.QRCode(box.querySelector(".ga-qrcard__code"), { text: url, width: 176, height: 176, colorDark: "#2A2118", colorLight: "#ffffff", correctLevel: global.QRCode.CorrectLevel.M });
      box.addEventListener("click", function () { box.remove(); });
    }).catch(function () { GoDialog.alert("QR-Code ging nicht (keine Verbindung?)."); });
  }

  function openInfo(id) {
    if (!st) return;
    var person = (st.accounts || []).filter(function (a) { return String(a.account_id) === String(id); })[0] || {};
    var box = document.createElement("div");
    box.className = "ga-info";
    box.innerHTML = '<div class="ga-info__card" role="dialog" aria-modal="true"><p class="cp-hint">Lade…</p></div>';
    document.body.appendChild(box);
    var card = box.querySelector(".ga-info__card");
    function close() { if (box.parentNode) box.parentNode.removeChild(box); }
    box.addEventListener("click", function (e) {
      if (e.target === box || e.target.closest("[data-gi-close]")) { close(); return; }
      if (e.target.closest("[data-gi-goal]")) { editGoal(id, function () { close(); openInfo(id); }); return; }
      if (e.target.closest("[data-gi-req]")) { close(); requestCoach(id); return; }
      if (e.target.closest("[data-gi-pen]")) {
        /* Stift: Löschen / Hochladen / Abbrechen */
        var savePhoto = function (url) {
          return host.rest("rpc/go_admin_update_account", { method: "POST", body: { p_account: id, p_photo: url } })
            .then(function () {
              (st.coachInfo[String(id)] || (st.coachInfo[String(id)] = {})).photo_url = url || null;
              var acc = (st.accounts || []).filter(function (x) { return String(x.account_id) === String(id); })[0];
              if (acc) acc.photo_url = url || null;
              close();
              openInfo(id);
              paint();
              if (host.toast) host.toast(url ? "Foto gespeichert" : "Foto gelöscht");
            })
            .catch(function () { GoDialog.alert("Das braucht go-admin-groups.sql in Supabase."); });
        };
        GoDialog.choose("Foto", [
          { label: "Löschen", value: "del" },
          { label: "Hochladen", value: "up" }
        ], { center: true, cancel: "Abbrechen" }).then(function (v) {
          if (v === "up") pickPhoto(savePhoto);
          else if (v === "del") savePhoto("");
        });
      }
    });
    var enc = encodeURIComponent(id);
    var nowIso = new Date().toISOString();
    var since30 = new Date(Date.now() - 30 * 864e5).toISOString();
    function q(path) { return host.rest(path).catch(function () { return null; }); }
    Promise.all([
      q("go_accounts?id=eq." + enc + "&select=*"),
      q("enrollments?user_id=eq." + enc + "&status=eq.aktiv&select=course_id,start_date&order=start_date.desc&limit=1"),
      q("events?user_id=eq." + enc + "&status=eq.erledigt&select=title,starts_at&order=starts_at.desc&limit=1"),
      q("events?user_id=eq." + enc + "&status=eq.geplant&starts_at=gte." + encodeURIComponent(nowIso) + "&select=title,starts_at&order=starts_at.asc&limit=1"),
      q("events?user_id=eq." + enc + "&status=eq.erledigt&starts_at=gte." + encodeURIComponent(since30) + "&select=id&limit=500"),
      q("go_friends?account_id=eq." + enc + "&select=friend_id&limit=500")
    ]).then(function (r) {
      var a = (r[0] && r[0][0]) || {};
      var en = r[1] && r[1][0];
      var courseJob = en && en.course_id ? q("courses?id=eq." + encodeURIComponent(en.course_id) + "&select=title&limit=1") : Promise.resolve(null);
      return courseJob.then(function (course) {
        if (!box.parentNode) return;
        var about = parseJson(a.about_me, {}) || {};
        if (typeof about !== "object") about = { text: String(about) };
        var rows = [];
        function row(label, html) { if (html) rows.push('<div class="ga-irow"><span>' + esc(label) + "</span><b>" + html + "</b></div>"); }
        var accs = st.accounts || [];
        var nameOf = function (aid) {
          var hit = accs.filter(function (x) { return String(x.account_id) === String(aid); })[0];
          return hit ? hit.name : "";
        };
        var coachees = accs.filter(function (x) { return String(x.trainer_id || "") === String(id); }).map(function (x) { return x.name; });
        var own = splitGoals(a.training_goal);
        var extra = splitGoals(a.coach_goals).filter(function (g) { return own.indexOf(g) < 0; });
        row("Ziele", esc(own.concat(extra.map(function (g) { return g + " (ergänzt)"; })).join(" · ") || "–"));
        row("Wochenplan", course && course[0] ? esc(course[0].title) + (en.start_date ? " · seit " + esc(dateDe(en.start_date)) : "") : "kein Plan");
        row("Nächstes", r[3] && r[3][0] ? esc(r[3][0].title || "Training") + " · " + esc(whenEv(r[3][0].starts_at)) : "");
        row("Zuletzt", r[2] && r[2][0] ? esc(r[2][0].title || "Training") + " · " + esc(whenEv(r[2][0].starts_at)) : "noch nichts erledigt");
        row("30 Tage", r[4] ? esc(String(r[4].length)) + " erledigt" : "");
        row("Coach", a.trainer_id ? esc(nameOf(a.trainer_id) || "ja") : "");
        row("Coachees", a.is_trainer ? esc(coachees.join(", ") || "noch keine") : "");
        row("Freunde", r[5] ? esc(String(r[5].length)) : "");
        row("Über mich", esc(about.text || ""));
        var links = [];
        if (about.instagram) links.push('<a href="' + esc(socialHref("instagram", about.instagram)) + '" target="_blank" rel="noopener">Instagram</a>');
        if (about.linkedin) links.push('<a href="' + esc(socialHref("linkedin", about.linkedin)) + '" target="_blank" rel="noopener">LinkedIn</a>');
        row("Links", links.join(" · "));
        row("Orte", esc(placeList(a.workout_places).join(" · ")) + (a.places_findable ? " (auffindbar)" : ""));
        row("Mantra", esc(a.mantra || ""));
        row("Telefon", esc(a.whatsapp_phone || (/\d{5,}/.test(String(a.phone || "")) ? a.phone : "")));
        row("E-Mail", esc(about.email || ""));
        var lnk = (st.links && st.links[String(id)]) || {};
        row("Gruppe", esc((lnk.groups || []).join(", ")));
        row("Circle", esc((lnk.circles || []).join(", ")));
        row("Status", a.paused_at ? "pausiert seit " + esc(dateDe(a.paused_at)) : "");
        row("ID", esc(a.serial_number || ""));
        row("Login-Code", esc(a.invite_code || ""));
        row("Dabei seit", esc(dateDe(a.created_at || person.at)));
        row("Datenschutz", a.privacy_ack_at ? "zugestimmt " + esc(dateDe(a.privacy_ack_at)) : "noch nicht zugestimmt");
        row("Erinnerung", a.wa_reminder ? "WhatsApp 19 Uhr an" : "");
        row("Tagebuch", a.diary_visibility === "friends" ? "für Freunde sichtbar" : "privat");
        var books = ((st.data && st.data.bookings) || []).filter(function (b) { return String(b.account_id) === String(id); })
          .map(function (b) { return b.type === "coach_offer" ? "möchte Coach werden" : (b.title || TYPE_TITLE[b.type] || b.type); });
        row("Buchungen", esc(books.join(" · ")));
        var photo = a.photo_url || person.photo_url;
        var faceHtml = '<div class="ga-photo">' + (photo ? '<img src="' + esc(photo) + '" alt="" />' :
          "<span>" + esc(String(a.name || person.name || "?").slice(0, 1)) + "</span>") +
          '<button type="button" class="ga-pen" data-gi-pen="1" aria-label="Foto ändern">' + PEN + "</button></div>";
        var req = !a.is_trainer && coachRequested(id);
        card.innerHTML = '<div class="ga-info__top">' + faceHtml + '<p class="ga-info__name">' + esc(a.name || person.name || "?") +
          (a.nickname ? '<span class="ga-info__nick">@' + esc(a.nickname) + "</span>" : "") + "</p></div>" +
          rows.join("") +
          '<div class="ga-info__btns">' +
          (req ? '<button type="button" class="is-dark" data-gi-req="1">Anfrage Coach</button>' : "") +
          '<button type="button" data-gi-goal="1">Ziel hinzufügen</button>' +
          '<button type="button" class="is-quiet" data-gi-close="1">Schließen</button></div>';
      });
    });
  }

  function onClick(e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-ga-broadcast],[data-ga-close],[data-ga-burger],[data-ga-group],[data-ga-tab],[data-ga-coach],[data-ga-wa],[data-ga-sub],[data-ga-block],[data-ga-rdone],[data-ga-media],[data-ga-del],[data-ga-goal],[data-ga-info],[data-ga-req],[data-ga-vc],[data-ga-role],[data-ga-user],[data-gx],[data-gpl],[data-ga-places],[data-ga-plan],[data-ga-rec],[data-ga-uf],[data-ga-nfreset],[data-gt],[data-ga-admin],[data-ga-new],[data-ga-qr],[data-ga-pdfall],[data-ga-us],[data-ga-ts],[data-ga-trash],[data-ga-mg],[data-ga-log],[data-ga-an],[data-galt]") : null;
    if (st && st.menu && !st.menu.hidden && (!t || !t.hasAttribute("data-ga-burger"))) st.menu.hidden = true;
    /* Desktop-Dropdowns schließen, sobald irgendwo außerhalb eines Gruppenknopfs geklickt wird */
    if (st && st.tabs && (!t || !t.hasAttribute("data-ga-group"))) {
      var openMenus = st.tabs.querySelectorAll(".ga-grpmenu");
      for (var gi = 0; gi < openMenus.length; gi++) openMenus[gi].hidden = true;
    }
    if (!t) return;
    if (t.hasAttribute("data-ga-burger")) { st.menu.hidden = !st.menu.hidden; return; }
    if (t.hasAttribute("data-ga-group")) {
      var grpMenu = t.parentNode.querySelector(".ga-grpmenu");
      var wasHidden = grpMenu && grpMenu.hidden;
      var all = st.tabs ? st.tabs.querySelectorAll(".ga-grpmenu") : [];
      for (var gj = 0; gj < all.length; gj++) all[gj].hidden = true;
      if (grpMenu && wasHidden) grpMenu.hidden = false;
      return;
    }
    if (t.hasAttribute("data-ga-broadcast")) { broadcast(); return; }
    if (t.hasAttribute("data-ga-del")) { deleteAccount(t); return; }
    if (t.hasAttribute("data-ga-role")) { roleMenu(t.getAttribute("data-ga-role")); return; }
    if (t.hasAttribute("data-ga-admin")) { adminMenu(t.getAttribute("data-ga-admin")); return; }
    if (t.hasAttribute("data-gt")) { ticketAction(t); return; }
    if (t.hasAttribute("data-ga-new")) { openNew(); return; }
    if (t.hasAttribute("data-ga-pdfall")) {
      var ids = (st.accounts || []).filter(function (a) { return qMatch("coaches", a.account_id, a.name) && ufMatch(a); }).map(function (a) { return String(a.account_id); });
      exportSheets(ids, st.uf.day);
      return;
    }
    if (t.hasAttribute("data-ga-qr")) { openQr(t.getAttribute("data-ga-qr")); return; }
    if (t.hasAttribute("data-ga-log")) { openUsageLog(t.getAttribute("data-ga-log")); return; }
    if (t.hasAttribute("data-ga-an")) { onAnalyse(t); return; }
    if (t.hasAttribute("data-ga-mg")) { setMaxGroups(t); return; }
    if (t.hasAttribute("data-ga-user")) { userMenu(t.getAttribute("data-ga-user")); return; }
    if (t.hasAttribute("data-ga-places")) { userPlaces(t.getAttribute("data-ga-places")); return; }
    if (t.hasAttribute("data-ga-plan")) { userWeek(t.getAttribute("data-ga-plan")); return; }
    if (t.hasAttribute("data-ga-rec")) { openRec(t.getAttribute("data-ga-rec")); return; }
    if (t.getAttribute("data-ga-uf") === "reset") { st.uf = {}; ufSave(); paint(); return; }
    if (t.hasAttribute("data-ga-us")) { onUserSort(t); return; }
    if (t.hasAttribute("data-ga-ts")) { onTicketSort(t); return; }
    if (t.hasAttribute("data-ga-trash")) { onTrash(t); return; }
    if (t.hasAttribute("data-ga-nfreset")) { st.nf[t.getAttribute("data-ga-nfreset")] = {}; paint(); return; }
    if (t.hasAttribute("data-gpl")) { onPlace(t); return; }
    if (t.hasAttribute("data-galt")) { onAlt(t); return; }
    if (t.hasAttribute("data-gx")) {
      var gx = t.getAttribute("data-gx"), gk = t.getAttribute("data-gk"), gid = t.getAttribute("data-gid");
      if (gx === "coach") orgCoach(gk, gid);
      else if (gx === "places") orgPlaces(gk, gid);
      else if (gx === "add") orgAdd(gk, gid);
      else if (gx === "photo") orgPhoto(gk, gid);
      else if (gx === "member") {
        /* Mitglied: zu Nutzer wechseln und die Infobox öffnen */
        st.tab = "coaches";
        paint();
        openInfo(gid);
      }
      return;
    }
    if (t.hasAttribute("data-ga-goal")) { editGoal(t.getAttribute("data-ga-goal")); return; }
    if (t.hasAttribute("data-ga-info")) { openInfo(t.getAttribute("data-ga-info")); return; }
    if (t.hasAttribute("data-ga-req")) { requestCoach(t.getAttribute("data-ga-req")); return; }
    if (t.hasAttribute("data-ga-sub")) { decideSub(t.getAttribute("data-ga-sub")); return; }
    if (t.hasAttribute("data-ga-block")) { blockUser(t.getAttribute("data-ga-block"), t.getAttribute("data-ga-name")); return; }
    if (t.hasAttribute("data-ga-rdone")) {
      host.rest("rpc/go_admin_report_done", { method: "POST", body: { p_id: t.getAttribute("data-ga-rdone") } })
        .then(loadReports).catch(function () { if (host.toast) host.toast("Ging nicht"); });
      return;
    }
    if (t.hasAttribute("data-ga-media")) { decideMedia(t.getAttribute("data-ga-media")); return; }
    if (t.hasAttribute("data-ga-wa")) { markWa(t.getAttribute("data-ga-wa")); return; }
    if (t.hasAttribute("data-ga-close")) return close();
    if (t.hasAttribute("data-ga-tab")) {
      var tab = t.getAttribute("data-ga-tab");
      if (tab === "editor") { location.href = "/workout/kurse/?from=admin"; return; }
      st.tab = tab;
      paint();
      return;
    }
    if (t.hasAttribute("data-ga-coach")) setCoach(t);
    if (t.hasAttribute("data-ga-vc")) verifyCoach(t);
  }

  /* Blaues c geben (Bestätigen links, Abbrechen rechts) oder wieder entziehen */
  function verifyCoach(btn) {
    var id = btn.getAttribute("data-ga-vc");
    var off = btn.getAttribute("data-on") === "1";
    if (!global.GoDialog) return;
    GoDialog.confirm(off ? "Blaues c und Coach-Rolle entziehen?" : "Willst Du dem Coach einen blauen Haken geben?",
      { ok: off ? "Entziehen" : "Bestätigen", cancel: "Abbrechen", row: true }).then(function (yes) {
      if (!yes) return;
      btn.disabled = true;
      host.rest("rpc/go_admin_verify_coach", { method: "POST", body: { p_account: id, p_on: !off } })
        .then(function () {
          var ci = st.coachInfo[String(id)] || (st.coachInfo[String(id)] = {});
          ci.coach_verified_at = off ? null : new Date().toISOString();
          if (!off) ci.coach_self_at = ci.coach_self_at || ci.coach_verified_at;
          var person = (st.accounts || []).filter(function (a) { return String(a.account_id) === String(id); })[0];
          if (person) person.is_trainer = !off;
          paint();
          if (host.toast) host.toast(off ? "Blaues c entzogen" : "Blaues c vergeben");
        })
        .catch(function () {
          btn.disabled = false;
          if (host.toast) host.toast("Hat nicht geklappt (go-coach-self.sql ausgeführt?)");
        });
    });
  }

  /* Mitteilung an alle (go-messages.sql) */
  function broadcast() {
    if (!global.GoDialog) return;
    GoDialog.prompt("Mitteilung an alle Nutzer", "", { ok: "Prüfen" }).then(function (text) {
      text = String(text || "").trim();
      if (!text) return;
      text = text.slice(0, 600);
      return GoDialog.confirm("So senden?\n\n" + text, { ok: "An alle senden" }).then(function (ok) {
        if (!ok) return;
        return host.rest("go_messages", { method: "POST", prefer: "return=minimal", body: { body: text, kind: "update", from_id: me() } })
          .then(function () { if (host.toast) host.toast("Mitteilung ist raus"); })
          .catch(function (err) {
            var m = String((err && err.message) || "");
            GoDialog.alert(/go_messages|relation|schema/.test(m) ? "Dafür muss go-messages.sql in Supabase laufen." : "Senden ging nicht: " + m.slice(0, 120));
          });
      });
    });
  }

  function onChange(e) {
    if (st && e.target && e.target.closest && e.target.closest("[data-ga-andays],[data-ga-anfk],[data-ga-anfo],[data-ga-anfv],[data-ga-ansk],[data-ga-ansd]") && onAnalyseChange(e.target)) return;
    var tsk = e.target && e.target.closest ? e.target.closest("select[data-ga-tsk],select[data-ga-tsd]") : null;
    if (tsk && st) {
      var ti = parseInt(tsk.getAttribute("data-ga-tsk") || tsk.getAttribute("data-ga-tsd"), 10), tl = tsGet();
      if (tl[ti]) {
        if (tsk.hasAttribute("data-ga-tsk")) { tl[ti].k = tsk.value; tl[ti].d = "asc"; } else tl[ti].d = tsk.value;
        tsSave(); paint();
      }
      return;
    }
    var tn = e.target && e.target.getAttribute ? e.target.getAttribute("data-gt-note") : null;
    if (tn && st) {
      var nv = String(e.target.value || "").trim();
      var was = ((st.tickets || []).filter(function (x) { return String(x.id) === tn; })[0] || {}).tech_note || "";
      if (nv === was) return;
      host.rest("go_tickets?id=eq." + tn, { method: "PATCH", prefer: "return=minimal", body: { tech_note: nv || null, updated_at: new Date().toISOString() } })
        .then(function () { (st.tickets || []).forEach(function (x) { if (String(x.id) === tn) x.tech_note = nv; }); })
        .catch(function () { GoDialog.alert("Notiz speichern ging nicht (go-admin-tickets-bilder.sql ausgeführt?)"); });
      return;
    }
    var usk = e.target && e.target.closest ? e.target.closest("select[data-ga-usk],select[data-ga-usd]") : null;
    if (usk && st) {
      var ui = parseInt(usk.getAttribute("data-ga-usk") || usk.getAttribute("data-ga-usd"), 10), ul = usGet();
      if (ul[ui]) {
        if (usk.hasAttribute("data-ga-usk")) { ul[ui].k = usk.value; ul[ui].d = "asc"; } else ul[ui].d = usk.value;
        usSave(); paint();
      }
      return;
    }
    var uf = e.target && e.target.closest ? e.target.closest("select[data-ga-uf]") : null;
    if (uf && st) { ufLoad(); st.uf[uf.getAttribute("data-ga-uf")] = uf.value; ufSave(); paint(); return; }
    var tid = e.target && e.target.id;
    if (st && st.tkDraft && (tid === "gt-area" || tid === "gt-sec" || tid === "gt-sub")) {
      st.tkDraft.body = (document.getElementById("gt-body") || {}).value || st.tkDraft.body;
      if (tid === "gt-area") { st.tkDraft.area = e.target.value; st.tkDraft.section = ""; st.tkDraft.sub = ""; }
      if (tid === "gt-sec") { st.tkDraft.section = e.target.value; st.tkDraft.sub = ""; }
      if (tid === "gt-sub") st.tkDraft.sub = e.target.value;
      paint();
      return;
    }
    var tst = e.target && e.target.getAttribute ? e.target.getAttribute("data-gt-status") : null;
    if (tst && st) {
      var nst = e.target.value;
      host.rest("go_tickets?id=eq." + tst, { method: "PATCH", prefer: "return=minimal", body: { status: nst, updated_at: new Date().toISOString() } })
        .then(function () { (st.tickets || []).forEach(function (x) { if (String(x.id) === tst) x.status = nst; }); paint(); })
        .catch(function () { GoDialog.alert("Status ändern ging nicht."); });
      return;
    }
    var nfs = e.target && e.target.closest ? e.target.closest("select[data-ga-nf]") : null;
    if (nfs && st) { var nk = nfs.getAttribute("data-ga-nf").split("|"); nfOf(nk[0])[nk[1]] = nfs.value; paint(); return; }
    var sel = e.target && e.target.closest ? e.target.closest("[data-ga-cf]") : null;
    if (!sel || !st) return;
    st.cfs = st.cfs || {};
    var k = sel.getAttribute("data-gk") || "circle";
    (st.cfs[k] || (st.cfs[k] = {}))[sel.getAttribute("data-ga-cf")] = sel.value;
    paint();
  }

  function close() {
    if (st && st.root) st.root.remove();
    document.body.classList.remove("cp-open");
    st = null;
    if (host && host.onAdminClosed) host.onAdminClosed();
  }

  function open(h, tab) {
    host = h;
    ensureCss();
    if (st) close();
    var root = document.createElement("div");
    root.className = "cp ga-root";
    root.innerHTML =
      '<div class="ga-bar">' +
      '<button type="button" class="ga-round" data-ga-close aria-label="Zurück">' +
      '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.2 6.5 8.2 12l6 5.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '</button><h2>Admin</h2><button type="button" class="ga-round ga-burger" data-ga-burger aria-label="Menü"><span></span></button>' +
      '<div class="ga-menu" hidden></div></div>' +
      '<nav class="ga-tabs" aria-label="Admin"></nav>' +
      '<div class="cp-body"><p class="cp-hint">Lade…</p></div>';
    document.body.appendChild(root);
    document.body.classList.add("cp-open");
    st = { root: root, body: root.querySelector(".cp-body"), title: root.querySelector(".ga-bar h2"), menu: root.querySelector(".ga-menu"), tabs: root.querySelector(".ga-tabs"),
      tab: tab || "news", seenBefore: lastSeen(), data: null, accounts: [] };
    /* Markierungen an den Reitern brauchen die Daten schon beim Öffnen */
    setTimeout(function () { if (!st) return; if (!st.reports) loadReports(); if (!st.tickets) loadTickets(); if (!st.insp) loadInspiration(); if (!st.wl) loadWaitlist(); }, 400);
    root.addEventListener("click", onClick);
    root.addEventListener("change", onChange);
    ["dragover", "dragleave", "drop"].forEach(function (ev) { root.addEventListener(ev, onPlaceDrag); });
    paintMenu();
    load().then(function (data) {
      if (!st) return;
      st.data = data || {};
      st.accounts = (data && data.accounts) || [];
      paint();
      markSeen();
    }).catch(function () {
      if (!st) return;
      st.error = "Nachrichten konnten nicht geladen werden. Ist go-admin.sql in Supabase ausgeführt?";
      paint();
    });
  }

  global.GoAdmin = { open: open, unread: unread, close: close };
})(window);
