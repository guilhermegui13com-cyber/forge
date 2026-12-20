import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowRight, ArrowUpRight, Box, Minus, Plus, Search, ShoppingBag, Trash2 } from 'lucide-react';
import '@fontsource/barlow-condensed/900.css';
import '@fontsource/space-grotesk/400.css';
import '@fontsource/space-grotesk/700.css';
import { channels, getListings, media, storeLinks } from './data';
import './styles.css';

const Printer = lazy(() => import('./Printer'));
const Viewer = lazy(() => import('./Viewer'));
const Admin = lazy(() => import('./Admin'));
const cartKey = 'forge-cart-v1';
const routes = { '': 'Início', catalogo: 'Catálogo', galeria: 'Galeria 3D', projetos: 'Projetos personalizados', carrinho: 'Carrinho', painel: 'Painel da loja' };
const productImage = (file) => file.startsWith('https://') ? file : media(file);

class SceneBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function getRoute() {
  const route = window.location.hash.slice(1);
  return Object.hasOwn(routes, route) ? route : '';
}

function readCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(cartKey));
    return Array.isArray(saved) ? saved.filter((line) =>
      Number.isSafeInteger(line?.quantity) && line.quantity > 0 && line.quantity <= 99 &&
      typeof line.productId === 'string' && typeof line.variantId === 'string') : [];
  } catch {
    return [];
  }
}

function External({ href, children, className = '' }) {
  return <a className={className} href={href} target="_blank" rel="noopener noreferrer">
    {children} <ArrowUpRight size={15} aria-hidden="true" />
  </a>;
}

function Header({ route, count }) {
  return <header className="header">
    <div className="shell header-inner">
      <a href="#" className="brand" aria-label="Forge Store BR — início">
        <img src={media('forge.png')} width="54" height="54" alt="" /><span>FORGE</span>
      </a>
      <nav aria-label="Navegação principal">
        <a href="#catalogo" aria-current={route === 'catalogo' ? 'page' : undefined}>Catálogo</a>
        <a href="#galeria" aria-current={route === 'galeria' ? 'page' : undefined}>Galeria 3D</a>
        <a href="#projetos" className="projects-link" aria-current={route === 'projetos' ? 'location' : undefined}>Projetos personalizados</a>
        <a href="#carrinho" className="button cart-link" aria-current={route === 'carrinho' ? 'page' : undefined}>
          <ShoppingBag size={17} aria-hidden="true" /><span>Carrinho</span>{count > 0 && <b>{count}</b>}
        </a>
      </nav>
    </div>
  </header>;
}

function Home({ showProjects }) {
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [take, setTake] = useState(0);
  const [printing, setPrinting] = useState(!reduced && !showProjects);
  useEffect(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => {
      setReduced(query.matches);
      setPrinting(false);
    };
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);

  return <>
    <section className="hero shell">
      <div className="hero-media">
        <img src={media('impressao.png')} alt="Bico de impressora 3D acima de um vaso amarelo em espiral" fetchPriority="high" />
        {printing && !reduced && !showProjects && <SceneBoundary key={take} fallback={null}>
          <Suspense fallback={null}><Printer onDone={() => setPrinting(false)} /></Suspense>
        </SceneBoundary>}
      </div>
      <div className="hero-copy">
        <p className="eyebrow">Impressão 3D</p>
        <h1>Dê forma ao<br />que você<br />imagina.</h1>
        <p className="lead">Peças criativas, impressas camada por camada.</p>
        <div className="actions">
          <a href="#catalogo" className="button primary">Explorar catálogo <ArrowRight size={17} aria-hidden="true" /></a>
          <a href="#galeria" className="button">Galeria 3D</a>
        </div>
      </div>
    </section>
    <section className="process">
      <div className="shell process-inner">
        <div><h2>Da primeira camada à peça final</h2><p>Veja o bico da impressora depositar uma camada por vez.</p></div>
        {!reduced && <button className="button" onClick={() => {
          if (showProjects) window.location.hash = '';
          setTake(take + 1);
          setPrinting(true);
          window.scrollTo(0, 0);
        }}>
          Repetir impressão
        </button>}
      </div>
    </section>
    <CustomProjects active={showProjects} />
  </>;
}

function CustomProjects({ active }) {
  const heading = useRef(null);
  useEffect(() => {
    if (active) {
      heading.current.scrollIntoView({ block: 'start' });
      heading.current.focus({ preventScroll: true });
    }
  }, [active]);

  const request = [
    'Olá, Forge! Gostaria de um orçamento para um projeto de impressão 3D.',
    '',
    'Descrição da peça:',
    'Medidas, se souber:',
    'Quantidade, se souber:',
  ].join('\n');
  return <section id="projetos" className="shell projects" aria-labelledby="projects-title">
    <div className="projects-inner panel">
      <div>
        <h2 id="projects-title" tabIndex={-1} ref={heading}>Projetos personalizados</h2>
        <p className="lead">Conte o que você quer imprimir. Se tiver medidas, referências ou um arquivo STL, envie na conversa para ajudar no orçamento.</p>
      </div>
      <External className="button primary" href={storeLinks.whatsapp + '?text=' + encodeURIComponent(request)}>
        Pedir orçamento pelo WhatsApp
      </External>
    </div>
  </section>;
}

function PageTitle({ eyebrow, title, description }) {
  return <div className="page-title">
    <p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="lead">{description}</p>
  </div>;
}

const searchable = (value) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function Catalog({ products, add }) {
  const [query, setQuery] = useState('');
  const [channel, setChannel] = useState('');
  const visible = products.filter((product) =>
    searchable([product.name, ...product.variants.map(({ name }) => name)].join(' ')).includes(searchable(query.trim())) &&
    (!channel || product.variants.some((variant) => getListings(product, variant).some(({ key }) => key === channel))));

  return <section className="shell page">
    <PageTitle eyebrow="Loja Forge" title="Encontre sua próxima peça" description="Explore as criações da Forge e escolha onde comprar." />
    <div className="catalog-tools">
      <div className="filters" aria-label="Filtrar por marketplace">
        {[['', 'Todos'], ...Object.entries(channels)].map(([key, name]) =>
          <button key={key} className={'button ' + (channel === key ? 'primary' : '')}
            aria-pressed={channel === key} onClick={() => setChannel(key)}>{name}</button>)}
      </div>
      <label className="search"><Search size={19} aria-hidden="true" />
        <input type="search" placeholder="Buscar peça" aria-label="Buscar peça" value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
    </div>
    {visible.length ? <div className="product-grid">{visible.map((product) =>
      <ProductCard key={product.id + channel} product={product} channel={channel} add={add} />)}</div> :
      <div className="panel empty" role="status">
        <h2>{channel && !query ? 'Sem anúncios neste canal' : 'Nenhuma peça encontrada'}</h2>
        <button className="button" onClick={() => { setChannel(''); setQuery(''); }}>Ver todas as peças</button>
      </div>}
    {products.some((product) => product.illustrative) && <p className="catalog-note">Os conceitos de produto são exemplos ilustrativos.</p>}
  </section>;
}

function ProductCard({ product, channel, add }) {
  const variants = product.variants.filter((variant) =>
    !channel || getListings(product, variant).some(({ key }) => key === channel));
  const [variantId, setVariantId] = useState(variants[0].id);
  const variant = variants.find(({ id }) => id === variantId);
  return <article className="panel product">
    <img className="product-image" src={productImage(product.image)} alt={product.name} loading="lazy" />
    <div className="product-body">
      <h2>{product.name}</h2>
      {product.illustrative && <p>Conceito de produto</p>}
      <label className="variant">Variação
        <select aria-label={'Variação de ' + product.name} value={variantId} onChange={(event) => setVariantId(event.target.value)}>
          {variants.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
        </select>
      </label>
      <button className="button primary" onClick={() => add(product.id, variantId)}>Adicionar ao carrinho</button>
      <div className="listing-links">
        {getListings(product, variant).map(({ key, name, url }) => <External key={key} href={url}>{name}</External>)}
      </div>
    </div>
  </article>;
}

function ModelImage({ model, decorative = false }) {
  const [failed, setFailed] = useState([]);
  const candidates = [model.image ? productImage(model.image) : null, model.thumbnail];
  const image = candidates.find(url => url && !failed.includes(url));
  if (image) {
    return <img src={image} alt={decorative ? '' : model.name} loading="lazy"
      onError={() => setFailed(previous => [...previous, image])} />;
  }
  return <div className="model-placeholder" aria-hidden={decorative || undefined}><Box size={32} />{!decorative && <span>Miniatura indisponível</span>}</div>;
}

function Gallery() {
  const [models, setModels] = useState(null);
  const [failure, setFailure] = useState(false);
  const [selected, setSelected] = useState(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/models', { signal: controller.signal }).then(response => {
      if (!response.ok) throw new Error();
      return response.json();
    }).then(setModels).catch(error => {
      if (error.name !== 'AbortError') setFailure(true);
    });
    return () => controller.abort();
  }, []);

  const model = models?.find(entry => entry.id === selected) ?? models?.[0];
  return <section className="shell page">
    <PageTitle eyebrow="Acervo de modelos" title="A Forge em 360°" description="Escolha um modelo para explorar seus detalhes." />
    <div className="model-actions" style={{ marginBottom: 20 }}>
      <External className="button" href="https://makerworld.com/en">Explorar modelos no MakerWorld</External>
      <External className="button" href="https://bambulab.com/en">Bambu Lab</External>
    </div>
    {!model && <div className="panel empty" role={failure ? 'alert' : 'status'}>
      {failure ? 'Não foi possível carregar o acervo.' : models ? 'Nenhum modelo publicado.' : 'Carregando acervo…'}
    </div>}
    {model && <div className="gallery-grid">
      <figure className="panel">
        <div className="viewer">
          {active ? <SceneBoundary key={model.geometry} fallback={<div className="viewer-fallback">
            <ModelImage model={model} /><p role="alert">Não foi possível abrir a prévia 3D.</p>
          </div>}>
            <Suspense fallback={<p className="viewer-status" role="status">Carregando visualizador…</p>}><Viewer model={model} /></Suspense>
          </SceneBoundary> : <ModelImage key={model.id} model={model} />}
        </div>
        {active && <figcaption>Arraste para girar · Role ou use os botões para aproximar</figcaption>}
      </figure>
      <div className="model-info">
        <p className="eyebrow">Modelo em exibição</p><h2>{model.name}</h2><p className="lead">{model.description}</p>
        <div className="model-actions">
          {model.url && <External className="button primary" href={model.url}>Abrir link do modelo</External>}
          {model.geometry && <button className="button" onClick={() => setActive(!active)}><Box size={17} aria-hidden="true" />
            {active ? 'Voltar à miniatura' : 'Girar modelo'}
          </button>}
        </div>
        <div className="thumbs" aria-label="Modelos do acervo">
          {models.map((entry) => <button type="button" className="thumb" aria-pressed={entry.id === model.id}
            key={entry.id} onClick={() => { setSelected(entry.id); setActive(false); }}>
            <ModelImage model={entry} decorative /><span>{entry.name}</span>
          </button>)}
        </div>
      </div>
    </div>}
  </section>;
}

function Cart({ cart, products, update, changeVariant }) {
  const lines = cart.map((line) => {
    const product = products.find(({ id }) => id === line.productId);
    const variant = product.variants.find(({ id }) => id === line.variantId);
    return { ...line, product, variant, listings: getListings(product, variant) };
  });
  const message = [
    'Olá, Forge! Gostaria de consultar estas peças:',
    ...lines.map(({ product, variant, quantity }) => `• ${quantity} × ${product.name} — ${variant.name}${product.illustrative ? ' (exemplo ilustrativo)' : ''}`),
    'Podem confirmar disponibilidade e condições?',
  ].join('\n');
  return <section className="shell page">
    <PageTitle eyebrow="Sua seleção" title="Seu carrinho" description="Confira os itens e escolha como continuar." />
    {lines.length === 0 ? <div className="panel empty">
      <ShoppingBag size={28} aria-hidden="true" /><h2>Seu carrinho está vazio</h2>
      <a className="button primary" href="#catalogo">Explorar catálogo <ArrowRight size={17} aria-hidden="true" /></a>
    </div> : <div className="cart-grid">
      <div className="cart-items">
        {lines.map(({ product, variant, quantity, listings }) => <article className="panel cart-item" key={product.id + ':' + variant.id}>
          <img src={productImage(product.image)} alt="" />
          <div>
            <h2>{product.name}</h2>
            {product.illustrative && <p>Conceito de produto</p>}
            <div className="cart-controls">
              <label className="variant">Variação
                <select aria-label={'Variação de ' + product.name} value={variant.id} onChange={(event) => changeVariant(product.id, variant.id, event.target.value)}>
                  {product.variants.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
              <div className="stepper" aria-label="Quantidade" role="group">
                <button type="button" disabled={quantity <= 1} aria-label="Diminuir quantidade" onClick={() => update(product.id, variant.id, quantity - 1)}><Minus size={15} /></button>
                <output aria-label="Quantidade">{quantity}</output>
                <button type="button" disabled={quantity >= 99} aria-label="Aumentar quantidade" onClick={() => update(product.id, variant.id, quantity + 1)}><Plus size={15} /></button>
              </div>
              <button className="icon-button" aria-label="Remover item" onClick={() => update(product.id, variant.id, 0)}><Trash2 size={18} /></button>
            </div>
            {listings.length > 0 ? (
              <div className="cart-listings" role="group" aria-label={'Anúncios de ' + product.name + ' — ' + variant.name}>
                {listings.map(({ key, url }) => (
                  <External key={key} className="button" href={url}>
                    {key === 'shopee' ? 'Abrir anúncio na Shopee' : 'Abrir anúncio no Mercado Livre'}
                  </External>
                ))}
              </div>
            ) : <p>Sem anúncio cadastrado para esta variação.</p>}
          </div>
        </article>)}
      </div>
      <aside className="panel checkout">
        <h2>Como quer comprar?</h2>
        <External className="button primary" href={storeLinks.whatsapp + '?text=' + encodeURIComponent(message)}>Enviar seleção pelo WhatsApp</External>
        <p>A mensagem inclui todos os itens, variações e quantidades. Você pode revisar antes de enviar.</p>
        <div className="checkout-marketplaces">
          <h3>Shopee e Mercado Livre</h3>
          <p>Abra os anúncios nos itens do carrinho. Em cada marketplace, selecione a variação e a quantidade e adicione o item ao carrinho da plataforma.</p>
        </div>
        <External className="button" href={storeLinks.shopee}>Loja oficial na Shopee</External>
      </aside>
    </div>}
  </section>;
}

function App() {
  const [route, setRoute] = useState(getRoute);
  const [cart, setCart] = useState(readCart);
  const [catalog, setCatalog] = useState(null);
  const [catalogError, setCatalogError] = useState(false);
  const main = useRef(null);
  const reloadCatalog = useCallback(async () => {
    try {
      const response = await fetch('/api/products');
      if (!response.ok) throw new Error('Catálogo indisponível.');
      const products = await response.json();
      if (!Array.isArray(products)) throw new Error('Catálogo indisponível.');
      setCatalog(products);
      setCatalogError(false);
    } catch {
      setCatalogError(true);
      throw new Error('Não foi possível carregar o catálogo.');
    }
  }, []);
  useEffect(() => {
    reloadCatalog().catch(() => {});
  }, [route, reloadCatalog]);
  useEffect(() => {
    const onRoute = () => {
      setRoute(getRoute());
      window.scrollTo(0, 0);
      main.current?.focus({ preventScroll: true });
    };
    window.addEventListener('hashchange', onRoute);
    return () => window.removeEventListener('hashchange', onRoute);
  }, []);
  useEffect(() => {
    document.title = 'Forge Store BR · ' + routes[route];
  }, [route]);
  useEffect(() => {
    try { localStorage.setItem(cartKey, JSON.stringify(cart)); } catch { /* Session remains usable. */ }
  }, [cart]);

  function update(productId, variantId, quantity) {
    setCart((previous) => {
      const existing = previous.find((line) => line.productId === productId && line.variantId === variantId);
      if (!existing) return [...previous, { productId, variantId, quantity: quantity ?? 1 }];
      if (quantity === 0) return previous.filter((line) => line !== existing);
      return previous.map((line) => line === existing ? { ...line, quantity: quantity ?? Math.min(99, line.quantity + 1) } : line);
    });
  }

  function add(productId, variantId) {
    update(productId, variantId);
    window.location.hash = 'carrinho';
  }

  function changeVariant(productId, from, to) {
    if (from === to) return;
    setCart((previous) => {
      const source = previous.find((line) => line.productId === productId && line.variantId === from);
      const target = previous.find((line) => line.productId === productId && line.variantId === to);
      if (!target) return previous.map((line) => line === source ? { ...line, variantId: to } : line);
      return previous.filter((line) => line !== source)
        .map((line) => line === target ? { ...line, quantity: Math.min(99, target.quantity + source.quantity) } : line);
    });
  }

  const availableCart = catalog === null ? [] : cart.filter(({ productId, variantId }) =>
    catalog.some(product => product.id === productId && product.variants.some(variant => variant.id === variantId)));
  const needsCatalog = route === 'catalogo' || route === 'carrinho';

  return <>
    <a className="skip" href="#conteudo" onClick={(event) => { event.preventDefault(); main.current.focus(); }}>Ir para o conteúdo</a>
    <Header route={route} count={availableCart.reduce((total, { quantity }) => total + quantity, 0)} />
    <main id="conteudo" ref={main} tabIndex={-1}>
      {needsCatalog && catalog === null && <section className="shell page">
        {catalogError ? <>
          <p role="alert">Não foi possível carregar o catálogo.</p>
          <button className="button" onClick={() => reloadCatalog().catch(() => {})}>Tentar novamente</button>
        </> : <p role="status">Carregando catálogo…</p>}
      </section>}
      {route === 'catalogo' && catalog !== null && <Catalog products={catalog} add={add} />}
      {route === 'galeria' && <Gallery />}
      {route === 'carrinho' && catalog !== null && <Cart cart={availableCart} products={catalog} update={update} changeVariant={changeVariant} />}
      {route === 'painel' && <Suspense fallback={<p className="shell page" role="status">Carregando painel…</p>}>
        <Admin catalog={catalog} reloadCatalog={reloadCatalog} />
      </Suspense>}
      {(route === '' || route === 'projetos') && <Home showProjects={route === 'projetos'} />}
    </main>
    <footer className="footer"><div className="shell footer-inner">
      <span>Forge Store BR</span>
      <div><a href="#projetos">Projetos personalizados</a><External href={storeLinks.shopee}>Shopee</External><External href={storeLinks.whatsapp}>WhatsApp</External></div>
    </div></footer>
  </>;
}

createRoot(document.getElementById('root')).render(<App />);
