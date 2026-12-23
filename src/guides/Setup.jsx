// Гайд «Подключить профиль к сайту» (core guides/setup.js): шаги с командами, схемы меню по вики и ролик SkyCrypt.
// Схемы нарисованы по вики (Settings/UI, SkyBlock Menu) и подписаны «не скриншот». Ролик грузится только по нажатию:
// до этого — лишь кадр-обложка с loading="lazy", так что страница не тянет видео, пока человек не дошёл до шага 3.
import { useState } from 'react';
import { Card } from '../components/ui.jsx';
import { GuideHero, NextSteps, Section } from './parts.jsx';
import { Rich } from './Rich.jsx';

const T = id => `/api/texture/${id}`;
const MARK = { on: '✓', off: '✗', unknown: '?' };
const ICON = { skills: 'diamond_sword', collections: 'painting', inventory: 'chest', vault: 'ender_chest', museum: 'gold_block', banking: 'gold_ingot' };

// Схема меню-сундука: 9 колонок, cells = { 'ряд,колонка': [текстура, отметить?] } — раскладка по вики Settings/UI
function MenuGrid({ rows, cells, caption }) {
  const out = [];
  for (let r = 1; r <= rows; r++) for (let c = 1; c <= 9; c++) {
    const v = cells[`${r},${c}`];
    out.push(<i key={`${r},${c}`} className={v?.[1] ? 'hit' : ''}>{v && <img src={T(v[0])} alt="" width={22} height={22} loading="lazy" />}</i>);
  }
  return (
    <figure className="setup-fig">
      <div className="setup-grid" aria-hidden="true">{out}</div>
      <figcaption className="tiny muted">{caption}</figcaption>
    </figure>
  );
}

const HOTBAR = <MenuGrid rows={1} cells={{ '1,9': ['nether_star', 1] }} caption="Схема хотбара, не скриншот: Nether Star — последняя ячейка" />;
const API_MENU = (
  <MenuGrid rows={4} caption="Схема меню API Settings по вики, не скриншот: значок сверху, краска под ним"
    cells={{ '1,2': ['diamond_sword'], '1,4': ['painting'], '1,6': ['chest'], '1,8': ['ender_chest'], '2,2': ['lime_dye'], '2,4': ['gray_dye', 1], '2,6': ['gray_dye', 1], '2,8': ['lime_dye'], '3,5': ['gold_block'], '4,5': ['gray_dye', 1] }} />
);

// Ролик SkyCrypt (AGPL-3.0, как и сайт; public/video/NOTICE.txt). Видео — только после нажатия на обложку
function Video() {
  const [play, setPlay] = useState(false);
  return (
    <figure className="setup-video">
      {play ? (
        <video src="/video/enable-api.mp4" poster="/video/enable-api.jpg" autoPlay muted loop playsInline controls width={1920} height={1080} />
      ) : (
        <button type="button" className="setup-video-cover" onClick={() => setPlay(true)} aria-label="Показать ролик: как включить API в игре">
          <img src="/video/enable-api.jpg" alt="" loading="lazy" width={800} height={450} />
          <span className="setup-play" aria-hidden="true">▶</span>
        </button>
      )}
      <figcaption className="tiny muted">
        Ролик 15 с: все пять переключателей и Banking API. Видео: <a className="link" href="https://github.com/SkyCryptWebsite/SkyCryptv2" target="_blank" rel="noopener noreferrer">SkyCrypt</a> (SkyCrypt LLC), лицензия AGPL-3.0.
      </figcaption>
    </figure>
  );
}

const EXTRA = { menu: HOTBAR, api: <>{API_MENU}<Video /></> };

function Mine({ s }) {
  return (
    <Card title={s.title} news={s.news}>
      {s.note && <p className="muted small"><Rich text={s.note} /></p>}
      <div className="api-sw">
        {s.items.map(it => (
          <span key={it.key} className={`api-sw-item ${it.state}`}>
            <img src={T(ICON[it.key])} alt="" width={16} height={16} /><span><Rich text={it.text} /> {MARK[it.state]}</span>
            {it.hint && <span className="tiny muted">· {it.hint}</span>}
          </span>
        ))}
      </div>
    </Card>
  );
}

function Steps({ s }) {
  return (
    <Card title={s.title} news={s.news}>
      <ol className="setup-steps">
        {s.items.map((it, i) => (
          <li key={it.key} className="setup-step">
            <span className="step-num">{i + 1}</span>
            <div>
              <h4>{it.title}</h4>
              <p><Rich text={it.main || it.text} /></p>
              {it.cmds?.length > 0 && <p className="setup-cmds">{it.cmds.map(c => <code key={c}>{c}</code>)}</p>}
              {EXTRA[it.key]}
              {it.warn && <p className="setup-warn small"><Rich text={it.warn} /></p>}
              {it.note && <p className="muted small"><Rich text={it.note} /></p>}
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}

export default function Setup({ guide }) {
  return (
    <>
      <GuideHero guide={guide} />
      <NextSteps guide={guide} />
      {(guide.sections || []).filter(s => !s.howto).map((s, i) => (
        s.id === 'mine' ? <Mine key={i} s={s} /> : s.id === 'how' ? <Steps key={i} s={s} /> : <Section key={i} s={s} />
      ))}
    </>
  );
}
