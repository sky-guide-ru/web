// Гайд «Trophy Fish» по «Шаблону гайда v1»: цифры, награды Odger с сеткой 18 видов, план, шансы — блоками из core (view).
import { GuideHero, NextSteps, Section } from './parts.jsx';

export default function Trophy({ guide }) {
  return (
    <>
      <GuideHero guide={guide} />
      <NextSteps guide={guide} />
      {(guide.sections || []).map((s, i) => <Section key={i} s={s} />)}
    </>
  );
}
