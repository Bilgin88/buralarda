import { Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './stil.css';

/** Beklenmeyen bir hata olursa beyaz sayfa yerine çıkış yolu gösterir. */
class Koruma extends Component<{ children: ReactNode }, { hata: boolean }> {
  state = { hata: false };
  static getDerivedStateFromError() { return { hata: true }; }
  sifirla = () => {
    try { for (const k of Object.keys(localStorage)) if (k.startsWith('buralarda.')) localStorage.removeItem(k); } catch { /* yoksay */ }
    location.replace(location.pathname);
  };
  render() {
    if (!this.state.hata) return this.props.children;
    return (
      <div className="perde"><section className="karsila" role="alertdialog" aria-label="Hata">
        <h1>Bir şeyler ters gitti</h1>
        <p>Sayfayı yenilemek çoğunlukla yeter. Düzelmezse bu cihazdaki kayıtları (kaydettiklerin, işaretlerin) silip baştan başlayabilirsin.</p>
        <button className="ana" onClick={() => location.reload()}>Yenile</button>
        <button className="duz" onClick={this.sifirla}>Kayıtları sil ve baştan başla</button>
      </section></div>
    );
  }
}

createRoot(document.getElementById('kok')!).render(<Koruma><App /></Koruma>);
