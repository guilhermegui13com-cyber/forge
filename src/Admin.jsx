import React, { useEffect, useState } from 'react';
import { channels } from './data';
import AdminModels from './AdminModels';

function request(path, { method = 'GET', body, csrf } = {}) {
  return fetch('/api' + path, {
    method,
    credentials: 'same-origin',
    headers: method === 'GET' ? undefined : { 'Content-Type': 'application/json', 'X-Forge-CSRF': csrf ?? '' },
    body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
  }).then(async (response) => {
    if (response.status === 204) return null;
    const result = await response.json();
    if (!response.ok) {
      const error = new Error(result.error);
      error.status = response.status;
      throw error;
    }
    return result;
  });
}

const blankVariant = () => ({ name: '', listings: {} });
const blankProduct = () => ({ name: '', image: '', variants: [blankVariant()], listings: {}, illustrative: false });

function ListingFields({ listings, onChange, label }) {
  return <>
    {Object.entries(channels).map(([id, name]) => <label key={id}>{name}
      <input type="url" aria-label={name + ' ' + label} value={listings?.[id] ?? ''} maxLength={1024} placeholder="https://"
        onChange={(event) => onChange({ ...listings, [id]: event.target.value })} />
    </label>)}
  </>;
}

export default function Admin({ catalog, reloadCatalog }) {
  const [session, setSession] = useState(undefined);
  const [product, setProduct] = useState(null);
  const [section, setSection] = useState('products');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const abort = { done: false };
    request('/owner/session').then(
      (value) => { if (!abort.done) setSession(value); },
      (failure) => {
        if (abort.done) return;
        setSession(null);
        if (failure.status !== 401) setError(failure.message);
      },
    );
    return () => { abort.done = true; };
  }, []);

  async function act(action) {
    setError('');
    setNotice('');
    setPending(true);
    try {
      await action();
    } catch (failure) {
      if (session && failure.status === 401) setSession(null);
      setError(failure.message);
    } finally {
      setPending(false);
    }
  }

  function login(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    void act(async () => setSession(await request('/owner/login', { method: 'POST', body: values })));
  }

  function logout() {
    void act(async () => {
      await request('/owner/logout', { method: 'POST', csrf: session.csrf });
      setSession(null);
      setProduct(null);
    });
  }

  function change(key, value) {
    setProduct(previous => ({ ...previous, [key]: value }));
  }

  function changeVariant(index, fields) {
    change('variants', product.variants.map((variant, position) => position === index ? { ...variant, ...fields } : variant));
  }

  function save(event) {
    event.preventDefault();
    const path = product.id ? '/owner/products/' + product.id : '/owner/products';
    void act(async () => {
      const saved = await request(path, { method: product.id ? 'PUT' : 'POST', body: product, csrf: session.csrf });
      await reloadCatalog();
      setProduct(saved);
      setNotice('Produto salvo no catálogo.');
    });
  }

  function remove(id, name) {
    if (!window.confirm('Excluir "' + name + '" do catálogo?')) return;
    void act(async () => {
      await request('/owner/products/' + id, { method: 'DELETE', csrf: session.csrf });
      if (product?.id === id) setProduct(null);
      await reloadCatalog();
      setNotice('Produto excluído do catálogo.');
    });
  }

  return <section className="shell page">
    <div className="page-title"><p className="eyebrow">Forge Store BR</p><h1>Painel da loja</h1></div>
    {error && <p className="admin-message error" role="alert">{error}</p>}
    {notice && <p className="admin-message" role="status">{notice}</p>}
    {session === undefined && <p role="status">Verificando sessão…</p>}
    {session === null && <form className="panel admin-form login-form" onSubmit={login}>
      <h2>Acesso do responsável</h2>
      <label>E-mail<input name="email" type="email" maxLength={254} autoComplete="username" required /></label>
      <label>Senha<input name="password" type="password" maxLength={128} autoComplete="current-password" required /></label>
      <button className="button primary" disabled={pending}>Entrar</button>
    </form>}
    {session && <>
      <div className="admin-tabs" role="group" aria-label="Seções do painel">
        <button className="button" aria-pressed={section === 'products'} disabled={pending} onClick={() => setSection('products')}>Catálogo</button>
        <button className="button" aria-pressed={section === 'models'} disabled={pending} onClick={() => setSection('models')}>Gerenciar acervo</button>
        <button className="button" disabled={pending} onClick={logout}>Sair</button>
      </div>
      {section === 'models' ? <AdminModels request={request} session={session} act={act} pending={pending} setNotice={setNotice} /> : <>
      <div className="admin-toolbar">
        <h2>Produtos publicados</h2>
        <button className="button primary" disabled={pending} onClick={() => setProduct(blankProduct())}>Novo produto</button>
      </div>
      <div className="admin-layout">
        <div className="panel admin-list">
          {catalog === null ? <p>Carregando catálogo…</p> : catalog.length === 0 ? <p>O catálogo está vazio.</p> :
            catalog.map(item => <div key={item.id}>
              <span>{item.name}{item.illustrative && <small>Exemplo</small>}</span>
              <div>
                <button className="button" disabled={pending} onClick={() => setProduct(structuredClone(item))} aria-label={'Editar ' + item.name}>Editar</button>
                <button className="button" disabled={pending} onClick={() => remove(item.id, item.name)} aria-label={'Excluir ' + item.name}>Excluir</button>
              </div>
            </div>)}
        </div>
        {product && <form className="panel admin-form" onSubmit={save}>
          <h2>{product.id ? 'Editar produto' : 'Novo produto'}</h2>
          <label>Nome<input value={product.name} onChange={(event) => change('name', event.target.value)} maxLength={100} required /></label>
          <label>Imagem <small>URL HTTPS pública ou nome de um arquivo em public/media</small>
            <input value={product.image} onChange={(event) => change('image', event.target.value)} maxLength={1024} required />
          </label>
          <label className="admin-checkbox">
            <input type="checkbox" checked={product.illustrative} onChange={(event) => change('illustrative', event.target.checked)} />
            Identificar como exemplo ilustrativo
          </label>
          <fieldset>
            <legend>Anúncios do produto</legend>
            <ListingFields listings={product.listings} label="do produto" onChange={value => change('listings', value)} />
          </fieldset>
          <fieldset>
            <legend>Variações</legend>
            <p className="admin-help">Se uma variação tiver anúncio próprio, preencha o link abaixo. Caso contrário, ela usa o link do produto.</p>
            {product.variants.map((variant, index) => <div className="admin-variant" key={variant.id ?? index}>
              <label>Nome da variação {index + 1}<input value={variant.name} maxLength={60} required
                onChange={(event) => changeVariant(index, { name: event.target.value })} /></label>
              <ListingFields listings={variant.listings} label={'da variação ' + (index + 1)}
                onChange={listings => changeVariant(index, { listings })} />
              {product.variants.length > 1 && <button className="button" type="button" disabled={pending}
                onClick={() => change('variants', product.variants.filter((_, i) => i !== index))}>Remover variação {index + 1}</button>}
            </div>)}
            <button className="button" type="button" disabled={pending || product.variants.length >= 30}
              onClick={() => change('variants', [...product.variants, blankVariant()])}>Adicionar variação</button>
          </fieldset>
          <div className="admin-actions"><button className="button primary" disabled={pending}>Salvar produto</button>
            <button className="button" type="button" disabled={pending} onClick={() => setProduct(null)}>Cancelar</button></div>
        </form>}
      </div>
      </>}
    </>}
  </section>;
}
