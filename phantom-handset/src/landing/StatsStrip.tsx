import { handsetConfig } from '../config/handset-config';
import stats from '../generated/build-stats.json';

const built = handsetConfig.copy.landing.built;

/**
 * "How it was built". The numbers come from `generated/build-stats.json`, which
 * `scripts/write-stats.mjs` writes from the repository before every dev run and build.
 * No number is typed here.
 */
export function StatsStrip() {
  const items = [
    { id: 'specs', value: stats.specs, label: built.specsLabel },
    { id: 'requirements', value: stats.requirements, label: built.requirementsLabel },
    { id: 'tests', value: stats.tests, label: built.testsLabel },
  ];
  return (
    <section className="built" aria-labelledby="built-title">
      <h2 id="built-title" className="section-title">
        {built.title}
      </h2>
      <ul className="built__numbers">
        {items.map((item) => (
          <li key={item.id} className="built__item">
            <span className="built__value">{item.value}</span> <span className="built__label">{item.label}</span>
          </li>
        ))}
      </ul>
      <p className="built__note">{built.note}</p>
      <nav aria-label={built.linksLabel}>
        <ul className="built__links">
          {built.links.map((link) => (
            <li key={link.id}>
              <a href={link.url}>{link.label}</a>
            </li>
          ))}
        </ul>
      </nav>
    </section>
  );
}
