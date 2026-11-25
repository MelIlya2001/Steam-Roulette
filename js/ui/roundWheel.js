import { el, safeImageUrl, initials } from '../core/dom.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const CENTER = 200;
const RADIUS = 190;

function polar(radius, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: CENTER + radius * Math.cos(rad),
    y: CENTER + radius * Math.sin(rad),
  };
}

function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function iconNode(url, name) {
  const safe = safeImageUrl(url);
  if (!safe) {
    return el('span', { class: 'round-wheel__label-icon round-wheel__label-icon--text', text: initials(name || '?', 1) });
  }
  const img = el('img', {
    src: safe,
    alt: '',
    loading: 'lazy',
    decoding: 'async',
    referrerpolicy: 'no-referrer',
  });
  img.addEventListener('error', () => {
    img.remove();
  });
  return el('span', { class: 'round-wheel__label-icon' }, [img]);
}

function segmentPath(startAngle, endAngle) {
  const start = polar(RADIUS, startAngle);
  const end = polar(RADIUS, endAngle);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;
  return `M ${CENTER} ${CENTER} L ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${RADIUS} ${RADIUS} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)} Z`;
}

export function createRoundWheel({
  disc,
  segmentsGroup,
  labels,
  hubIcon,
  getIcon = () => '',
  getName = () => '',
  getTitle = () => '',
  segmentCount = 12,
}) {
  let animating = false;
  let currentItems = [];

  function resetTransform() {
    disc.style.setProperty('transition', 'none');
    disc.style.setProperty('transform', 'rotate(0deg)');
    void disc.offsetWidth;
  }

  function buildDisplay(items, winner = null) {
    const source = Array.isArray(items) ? items.filter(Boolean) : [];
    if (source.length === 0) return { list: [], winnerIndex: -1 };
    const count = Math.min(segmentCount, source.length);
    const list = [];
    let winnerIndex = -1;
    if (winner) {
      winnerIndex = Math.floor(Math.random() * count);
      const others = shuffle(source);
      for (let i = 0; i < count; i += 1) {
        if (i === winnerIndex) list.push(winner);
        else list.push(others[i % others.length]);
      }
    } else {
      for (let i = 0; i < count; i += 1) list.push(source[i % source.length]);
    }
    return { list, winnerIndex };
  }

  function renderDisc(list, winnerIndex = -1) {
    currentItems = list;
    segmentsGroup.replaceChildren();
    labels.replaceChildren();
    if (!list.length) {
      hubIcon.textContent = '🎲';
      return;
    }
    const segAngle = 360 / list.length;
    if (list.length === 1) {
      const circle = document.createElementNS(SVG_NS, 'circle');
      circle.setAttribute('cx', String(CENTER));
      circle.setAttribute('cy', String(CENTER));
      circle.setAttribute('r', String(RADIUS));
      circle.setAttribute('class', 'round-wheel__segment' + (winnerIndex === 0 ? ' is-winner' : ''));
      circle.setAttribute('fill', 'rgba(92, 200, 232, 0.14)');
      segmentsGroup.append(circle);
    } else {
      for (let i = 0; i < list.length; i += 1) {
        const path = document.createElementNS(SVG_NS, 'path');
        path.setAttribute('d', segmentPath(i * segAngle, (i + 1) * segAngle));
        path.setAttribute('class', 'round-wheel__segment' + (i === winnerIndex ? ' is-winner' : ''));
        path.setAttribute('fill', i % 2 === 0 ? 'rgba(92, 200, 232, 0.14)' : 'rgba(255, 255, 255, 0.045)');
        segmentsGroup.append(path);
      }
    }

    for (let i = 0; i < list.length; i += 1) {
      const item = list[i];
      const angle = (i + 0.5) * segAngle;
      const name = getName(item) || '';
      const label = el(
        'div',
        {
          class: 'round-wheel__label' + (i === winnerIndex ? ' is-winner' : ''),
          style: { '--a': `${angle}deg` },
          title: getTitle(item) || name,
        },
        [
          iconNode(getIcon(item), name),
          el('span', { class: 'round-wheel__label-name', text: name }),
        ],
      );
      labels.append(label);
    }
    hubIcon.textContent = '🎲';
  }

  function renderIdle(items) {
    if (animating) return;
    const { list } = buildDisplay(items);
    renderDisc(list);
    resetTransform();
  }

  function wait(ms) {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  function nextFrame() {
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve();
      };
      requestAnimationFrame(() => requestAnimationFrame(finish));
      // В фоновой вкладке requestAnimationFrame может не сработать — не подвешиваем прокрутку.
      window.setTimeout(finish, 160);
    });
  }

  async function animate(winner, items, { duration = 5200 } = {}) {
    if (animating || !winner) return false;
    animating = true;
    const { list, winnerIndex } = buildDisplay(items, winner);
    if (winnerIndex < 0) {
      animating = false;
      return false;
    }
    renderDisc(list, winnerIndex);
    resetTransform();
    await nextFrame();

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const actualDuration = reduced ? 500 : duration;
    const segAngle = 360 / list.length;
    const jitter = (Math.random() * 0.5 - 0.25) * segAngle;
    const spins = reduced ? 1 : 6;
    const target = 360 * spins - (winnerIndex + 0.5) * segAngle + jitter;

    disc.style.setProperty('transition', `transform ${actualDuration}ms cubic-bezier(0.08, 0.82, 0.17, 1)`);
    disc.style.setProperty('transform', `rotate(${target.toFixed(2)}deg)`);

    await wait(actualDuration + 120);
    animating = false;
    return true;
  }

  function clear() {
    currentItems = [];
    segmentsGroup.replaceChildren();
    labels.replaceChildren();
    hubIcon.textContent = '🎲';
    resetTransform();
  }

  return {
    renderIdle,
    animate,
    clear,
    get animating() {
      return animating;
    },
    get items() {
      return [...currentItems];
    },
  };
}
