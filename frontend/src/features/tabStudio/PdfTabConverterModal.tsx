// ============================================================================
// ARTGUITAR — 100% Zero-API PDF-to-TAB Converter & Side-by-Side Visual Review
//   Mode 1 (Instant Offline Vector Engine — ZERO API, ZERO Internet, <0.2s):
//     Reads digital PDFs (Blues sem Fronteiras, Kiko Loureiro, Guitar Pro,
//     GuitarTabsX, MuseScore) directly via PyMuPDF geometry -> AlphaTab + .GP5!
//   Mode 2 (Zero-API Copy/Paste Assistant for Scanned Image PDFs):
//     Exports crisp 300 DPI PNG + ready musical prompt -> drop into free
//     Gemini Web / ChatGPT (or Antigravity chat) -> paste back -> AlphaTab + .GP5!
// ============================================================================

import React, { useEffect, useRef, useState } from 'react';
import {
  Zap,
  ClipboardCopy,
  Download,
  X,
  Check,
  AlertTriangle,
  FileMusic,
  RefreshCw,
  Save,
  Code2,
  ClipboardPaste,
} from 'lucide-react';
import {
  apiClient,
  type ConvertedTabRecord,
  type MediaFileItem,
  type PdfPagePreview,
  type PdfPromptKitResponse,
} from '../../api/client';

type ConvertModeTab = 'offline' | 'assistant';

interface PdfTabConverterModalProps {
  open: boolean;
  onClose: () => void;
  sourceMedia?: MediaFileItem | null;
  uploadedFile?: { filename: string; pdfBase64: string } | null;
  onConverted: (tab: ConvertedTabRecord) => void;
  onOpenInStudio: (tab: ConvertedTabRecord) => void;
  onOpenGP8: (gp5Path: string) => void;
  onNotify: (msg: string) => void;
}

export const PdfTabConverterModal: React.FC<PdfTabConverterModalProps> = ({
  open,
  onClose,
  sourceMedia,
  uploadedFile,
  onConverted,
  onOpenInStudio,
  onOpenGP8,
  onNotify,
}) => {
  const [modeTab, setModeTab] = useState<ConvertModeTab>('offline');
  const [inspecting, setInspecting] = useState<boolean>(false);
  const [pdfTitle, setPdfTitle] = useState<string>('');
  const [pageCount, setPageCount] = useState<number>(0);
  const [pages, setPages] = useState<PdfPagePreview[]>([]);
  const [selectedPages, setSelectedPages] = useState<number[]>([1]);
  const [existingTab, setExistingTab] = useState<ConvertedTabRecord | null>(null);

  const [converting, setConverting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [resultTab, setResultTab] = useState<ConvertedTabRecord | null>(null);

  // Zero-API Assistant state (for scanned image PDFs)
  const [kitLoading, setKitLoading] = useState<boolean>(false);
  const [promptKit, setPromptKit] = useState<PdfPromptKitResponse | null>(null);
  const [pastedText, setPastedText] = useState<string>('');
  const [importingPaste, setImportingPaste] = useState<boolean>(false);

  // Fine-tune editor state
  const [showTexEditor, setShowTexEditor] = useState<boolean>(false);
  const [editTex, setEditTex] = useState<string>('');
  const [savingTex, setSavingTex] = useState<boolean>(false);

  const previewAlphaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    setResultTab(null);
    setPromptKit(null);
    setPastedText('');
    setShowTexEditor(false);

    const runInspect = async () => {
      setInspecting(true);
      setPages([]);
      setExistingTab(null);
      let res = null;
      if (sourceMedia) {
        res = await apiClient.inspectPdf(sourceMedia.id);
      } else if (uploadedFile) {
        res = await apiClient.inspectPdfUpload(uploadedFile.filename, uploadedFile.pdfBase64);
      }
      setInspecting(false);
      if (!res?.ok) {
        setErrorMsg(res?.error || 'Não foi possível inspecionar este PDF.');
        return;
      }
      setPdfTitle(
        res.title || sourceMedia?.clean_name || sourceMedia?.display_name || uploadedFile?.filename || 'Tab PDF'
      );
      setPageCount(res.page_count || 0);
      const list = res.pages || [];
      setPages(list);
      const defaultSel = list.slice(0, Math.min(2, list.length)).map((p) => p.page);
      setSelectedPages(defaultSel);

      // Automatically pick the smartest tab: Offline Vector if digital TAB detected, Assistant if scanned image!
      const anyVector = list.some((p) => p.is_vector_tab);
      setModeTab(anyVector ? 'offline' : 'assistant');

      if (res.existing_tab) {
        setExistingTab(res.existing_tab);
      }
    };

    runInspect();
  }, [open, sourceMedia?.id, uploadedFile?.filename]);

  // Render AlphaTab SVG preview whenever resultTab or editTex updates
  useEffect(() => {
    if (!open || !resultTab || !previewAlphaRef.current) return;
    const container = previewAlphaRef.current;
    container.innerHTML = '';
    const tex = editTex || resultTab.alphatex || '';
    if (!tex) return;
    if (!window.alphaTab?.AlphaTabApi) {
      container.innerHTML = `<pre style="padding:10px;font-size:11px;white-space:pre-wrap;">${tex}</pre>`;
      return;
    }
    let api: InstanceType<NonNullable<typeof window.alphaTab>['AlphaTabApi']> | null = null;
    try {
      api = new window.alphaTab.AlphaTabApi(container, {
        core: { engine: 'svg', logLevel: 0 },
        display: { staveProfile: window.alphaTab.StaveProfile.Default, scale: 0.9 },
        player: { enablePlayer: false },
      });
      api.tex(tex);
    } catch {
      container.innerHTML =
        '<div style="padding:10px;color:#b91c1c;font-size:12px;">Erro de sintaxe AlphaTex — ajuste no editor abaixo.</div>';
    }
    return () => {
      try {
        api?.destroy();
      } catch {}
    };
  }, [open, resultTab, editTex]);

  if (!open) return null;

  const selectedHasVector = pages.some((p) => selectedPages.includes(p.page) && p.is_vector_tab);

  const togglePage = (p: number) => {
    setSelectedPages((prev) => {
      if (prev.includes(p)) return prev.filter((x) => x !== p);
      if (prev.length >= 12) {
        onNotify('Selecione até 12 páginas por conversão.');
        return prev;
      }
      return [...prev, p].sort((a, b) => a - b);
    });
  };

  const runOfflineConvert = async (force = false) => {
    if (!selectedPages.length) {
      setErrorMsg('Selecione pelo menos 1 página com tablatura.');
      return;
    }
    setErrorMsg('');
    setConverting(true);
    const res = await apiClient.convertPdfLocal({
      media_id: sourceMedia?.id,
      filename: uploadedFile?.filename,
      pdf_base64: uploadedFile?.pdfBase64,
      pages: selectedPages,
      title: pdfTitle,
      force,
    });
    setConverting(false);
    if (!res?.ok || !res.tab) {
      setErrorMsg(res?.error || 'Não foi possível ler vetores neste PDF.');
      if (res?.is_scanned) {
        setModeTab('assistant');
      }
      return;
    }
    setResultTab(res.tab);
    setEditTex(res.tab.alphatex || '');
    onConverted(res.tab);
    onNotify(
      res.cached
        ? 'TAB carregada do cache instantaneamente!'
        : 'PDF convertido 100% offline para AlphaTab + .GP5!'
    );
  };

  const buildPromptKit = async () => {
    if (!selectedPages.length) {
      setErrorMsg('Selecione pelo menos 1 página acima.');
      return;
    }
    setErrorMsg('');
    setKitLoading(true);
    const res = await apiClient.getPdfPromptKit({
      media_id: sourceMedia?.id,
      filename: uploadedFile?.filename,
      pdf_base64: uploadedFile?.pdfBase64,
      pages: selectedPages.slice(0, 4),
      title: pdfTitle,
    });
    setKitLoading(false);
    if (!res?.ok) {
      setErrorMsg(res?.error || 'Erro ao preparar imagens 300 DPI.');
      return;
    }
    setPromptKit(res);
    if (res.prompt && navigator.clipboard) {
      navigator.clipboard.writeText(res.prompt).catch(() => {});
      onNotify('Imagens prontas e Prompt Musical copiado para o Ctrl+V!');
    }
  };

  const handleImportPasted = async () => {
    if (!pastedText.trim()) {
      setErrorMsg('Cole a resposta (JSON ou AlphaTex) no campo abaixo.');
      return;
    }
    setErrorMsg('');
    setImportingPaste(true);
    const res = await apiClient.importPastedTab({
      text: pastedText,
      title: pdfTitle,
      media_id: sourceMedia?.id,
      pages_spec: selectedPages.join(',') || 'manual',
    });
    setImportingPaste(false);
    if (!res?.ok || !res.tab) {
      setErrorMsg(res?.error || 'Não foi possível interpretar o texto colado.');
      return;
    }
    setResultTab(res.tab);
    setEditTex(res.tab.alphatex || '');
    onConverted(res.tab);
    onNotify('TAB importada e arquivo .GP5 gerado com sucesso!');
  };

  const openExistingCached = async () => {
    if (!existingTab) return;
    const full = await apiClient.getConvertedTab(existingTab.id);
    const tabObj = full?.tab || existingTab;
    setResultTab(tabObj);
    setEditTex(tabObj.alphatex || '');
  };

  const handleSaveManualEdit = async () => {
    if (!resultTab) return;
    setSavingTex(true);
    const res = await apiClient.updateConvertedTab(resultTab.id, { alphatex: editTex });
    setSavingTex(false);
    if (res?.ok && res.tab) {
      setResultTab({ ...res.tab, page_images: resultTab.page_images });
      onConverted(res.tab);
      onNotify('Ajustes manuais na TAB salvos com sucesso!');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} style={{ zIndex: 90 }}>
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{ width: 'min(1120px, 96vw)', maxHeight: '92vh', overflowY: 'auto', padding: 18 }}
      >
        {/* Header — 100% Zero-API Clean */}
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="pill pill-emerald">CONVERSOR PDF → TAB (SEM API / SEM CHAVE)</span>
              <span className="pill pill-blue">.GP5 Nativo + AlphaTab SoundFont</span>
            </div>
            <h2 style={{ margin: '6px 0 0', fontSize: 18 }}>{pdfTitle || 'Converter Tablatura em PDF'}</h2>
          </div>
          <button className="btn btn-sm" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        {errorMsg && (
          <div
            className="card-subtle"
            style={{
              marginBottom: 12,
              borderColor: 'var(--rose)',
              color: '#fda4af',
              fontSize: 12.5,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <AlertTriangle size={16} />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* STEP 1: PAGE PICKER + MODE SELECTION */}
        {!resultTab && (
          <div>
            {existingTab && (
              <div
                className="card-subtle"
                style={{
                  marginBottom: 12,
                  borderColor: 'var(--emerald)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <div style={{ fontSize: 12.5 }}>
                  <strong style={{ color: 'var(--emerald)' }}>TAB já convertida salva em cache!</strong> (Páginas:{' '}
                  <span className="mono">{existingTab.pages_spec}</span> • {existingTab.bpm} BPM)
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button className="btn btn-sm btn-emerald" onClick={openExistingCached}>
                    Abrir TAB Salva Agora
                  </button>
                  <button className="btn btn-sm" onClick={() => runOfflineConvert(true)} disabled={converting}>
                    <RefreshCw size={13} /> Re-converter
                  </button>
                </div>
              </div>
            )}

            {/* Mode Tabs: Instant Offline Vector vs Zero-API Copy/Paste Assistant */}
            <div className="mode-tabs" style={{ marginBottom: 12 }}>
              <button
                className={`mode-tab ${modeTab === 'offline' ? 'active' : ''}`}
                onClick={() => setModeTab('offline')}
              >
                <Zap size={14} /> 1. Conversão Instantânea (100% Offline, Sem API)
              </button>
              <button
                className={`mode-tab ${modeTab === 'assistant' ? 'active' : ''}`}
                onClick={() => setModeTab('assistant')}
              >
                <ClipboardPaste size={14} /> 2. Assistente Sem API (Para PDFs Escaneados / Imagem)
              </button>
            </div>

            {/* Page Thumbnail Picker */}
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                {inspecting
                  ? 'Analisando páginas do PDF...'
                  : `Selecione as páginas com tablatura (${selectedPages.length} de ${pageCount} selecionadas):`}
              </div>
              {pages.length > 1 && (
                <div style={{ display: 'flex', gap: 5 }}>
                  <button
                    className="btn btn-sm"
                    onClick={() => setSelectedPages(pages.slice(0, Math.min(8, pages.length)).map((p) => p.page))}
                  >
                    Primeiras {Math.min(8, pages.length)}
                  </button>
                  <button className="btn btn-sm" onClick={() => setSelectedPages([])}>
                    Limpar
                  </button>
                </div>
              )}
            </div>

            {!inspecting && pages.length > 0 && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(134px, 1fr))',
                  gap: 10,
                  maxHeight: 280,
                  overflowY: 'auto',
                  padding: 4,
                  marginBottom: 14,
                }}
              >
                {pages.map((p) => {
                  const sel = selectedPages.includes(p.page);
                  return (
                    <button
                      key={p.page}
                      type="button"
                      onClick={() => togglePage(p.page)}
                      style={{
                        border: `2px solid ${sel ? 'var(--accent)' : 'var(--border)'}`,
                        borderRadius: 10,
                        background: sel ? 'rgba(245,158,11,0.12)' : 'var(--bg-subtle)',
                        padding: 6,
                        cursor: 'pointer',
                        textAlign: 'left',
                        position: 'relative',
                        color: 'var(--text-main)',
                      }}
                    >
                      <div style={{ position: 'relative', marginBottom: 5 }}>
                        <img
                          src={p.thumb_b64}
                          alt={`Página ${p.page}`}
                          style={{ width: '100%', height: 130, objectFit: 'contain', background: '#fff', borderRadius: 6 }}
                        />
                        {sel && (
                          <span
                            style={{
                              position: 'absolute',
                              top: 5,
                              right: 5,
                              width: 22,
                              height: 22,
                              borderRadius: '50%',
                              background: 'var(--accent)',
                              color: '#0b0e14',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 900,
                            }}
                          >
                            <Check size={14} />
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                        <span style={{ fontSize: 11.5, fontWeight: 800 }}>Pág. {p.page}</span>
                        <span
                          style={{
                            fontSize: 9.5,
                            fontWeight: 800,
                            padding: '1px 5px',
                            borderRadius: 4,
                            background: p.is_vector_tab ? 'rgba(16,185,129,0.2)' : 'rgba(56,189,248,0.18)',
                            color: p.is_vector_tab ? 'var(--emerald)' : 'var(--blue)',
                          }}
                        >
                          {p.is_vector_tab ? '⚡ Vetorial' : '🖼️ Scan'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* MODE 1: INSTANT OFFLINE VECTOR ENGINE */}
            {modeTab === 'offline' && (
              <div className="card-subtle" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <div style={{ fontSize: 12.5, maxWidth: 640 }}>
                  {selectedHasVector ? (
                    <>
                      <strong style={{ color: 'var(--emerald)' }}>✓ Tablatura vetorial detectada!</strong>{' '}
                      Converte localmente em menos de 1 segundo lendo as 6 cordas, compassos, barras de ritmo, acordes, bends, slides e técnicas — gerando <strong>AlphaTab + .GP5</strong> sem precisar de nenhuma chave de API!
                    </>
                  ) : (
                    <>
                      <strong style={{ color: 'var(--accent)' }}>Página parece ser imagem escaneada.</strong>{' '}
                      Você pode testar a leitura vetorial ou usar a aba <strong>2. Assistente Sem API</strong> ao lado para converter imagens escaneadas gratuitamente.
                    </>
                  )}
                </div>
                <button
                  className="btn btn-primary"
                  onClick={() => runOfflineConvert(false)}
                  disabled={converting || inspecting || selectedPages.length === 0}
                >
                  <Zap size={15} />{' '}
                  {converting ? 'Lendo Tablatura...' : `Converter Agora (${selectedPages.length} pág. — 100% Offline)`}
                </button>
              </div>
            )}

            {/* MODE 2: ZERO-API COPY/PASTE ASSISTANT FOR SCANNED IMAGE PDFs */}
            {modeTab === 'assistant' && (
              <div className="card-subtle" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ fontSize: 12.5 }}>
                  <strong style={{ color: 'var(--blue)' }}>Como converter PDFs escaneados sem nenhuma chave de API (3 passos):</strong>
                  <ol style={{ margin: '6px 0 0 18px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    <li>Clique em <strong>Preparar Imagem 300 DPI + Prompt</strong> abaixo (copia o prompt musical pronto automaticamente).</li>
                    <li>Solte a imagem baixada + <code>Ctrl+V</code> no <strong>Gemini Web</strong>, <strong>ChatGPT grátis</strong> ou aqui no chat do <strong>Antigravity</strong>.</li>
                    <li>Cole a resposta (JSON ou AlphaTex) na caixa abaixo e clique em <strong>Importar → AlphaTab + .GP5</strong>!</li>
                  </ol>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  <button
                    className="btn btn-blue btn-sm"
                    onClick={buildPromptKit}
                    disabled={kitLoading || selectedPages.length === 0}
                  >
                    <Download size={14} /> {kitLoading ? 'Renderizando...' : '1. Preparar Imagem 300 DPI + Copiar Prompt'}
                  </button>
                  {promptKit?.prompt && (
                    <button
                      className="btn btn-sm"
                      onClick={() => {
                        navigator.clipboard?.writeText(promptKit.prompt || '');
                        onNotify('Prompt Musical copiado!');
                      }}
                    >
                      <ClipboardCopy size={14} /> Copiar Prompt Novamente
                    </button>
                  )}
                  {promptKit?.images?.map((im) => (
                    <a
                      key={im.page}
                      href={im.data_url}
                      download={im.filename}
                      className="btn btn-sm btn-emerald"
                      style={{ textDecoration: 'none' }}
                    >
                      <Download size={13} /> Baixar Pág. {im.page} (.png)
                    </a>
                  ))}
                </div>

                <div>
                  <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--accent)', marginBottom: 4 }}>
                    3. Cole aqui o JSON Musical ou AlphaTex gerado:
                  </div>
                  <textarea
                    className="input mono"
                    rows={5}
                    style={{ width: '100%', fontSize: 11.5, resize: 'vertical' }}
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    placeholder='Cole aqui o JSON retornado (com compassos, notas, bends, alavanca e tremolo) ou código AlphaTex...'
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    className="btn btn-primary"
                    onClick={handleImportPasted}
                    disabled={importingPaste || !pastedText.trim()}
                  >
                    <ClipboardPaste size={15} /> {importingPaste ? 'Importando...' : 'Importar TAB & Gerar .GP5'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 2: SIDE-BY-SIDE VISUAL REVIEW & FINE-TUNE */}
        {resultTab && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div
              className="card-subtle"
              style={{
                borderColor: (resultTab.warnings?.length || 0) === 0 ? 'var(--emerald)' : 'var(--accent)',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <div style={{ fontSize: 12.5 }}>
                {(resultTab.warnings?.length || 0) === 0 ? (
                  <strong style={{ color: 'var(--emerald)' }}>
                    ✓ Todos os compassos validados! ({resultTab.bpm} BPM • Afinação {resultTab.tuning})
                  </strong>
                ) : (
                  <div>
                    <strong style={{ color: 'var(--accent)' }}>
                      TAB convertida com {resultTab.warnings!.length} aviso(s) rítmico(s) — confira lado a lado abaixo:
                    </strong>
                    <ul style={{ margin: '4px 0 0 18px', fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {resultTab.warnings!.slice(0, 5).map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button className="btn btn-sm" onClick={() => setResultTab(null)}>
                  Voltar às Páginas
                </button>
                <button className="btn btn-sm" onClick={() => setShowTexEditor((v) => !v)}>
                  <Code2 size={14} /> {showTexEditor ? 'Ocultar Ajuste Fino' : 'Ajuste Fino AlphaTex'}
                </button>
              </div>
            </div>

            {resultTab.page_images && resultTab.page_images.length > 0 && (
              <div className="card-subtle" style={{ padding: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-muted)', marginBottom: 6 }}>
                  PDF ORIGINAL (CONFERÊNCIA VISUAL)
                </div>
                <div style={{ maxHeight: 280, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {resultTab.page_images.map((src, idx) => (
                    <img
                      key={idx}
                      src={src}
                      alt={`Original ${idx + 1}`}
                      style={{ width: '100%', borderRadius: 6, background: '#fff' }}
                    />
                  ))}
                </div>
              </div>
            )}

            <div style={{ background: '#ffffff', color: '#0f172a', borderRadius: 10, padding: 10, maxHeight: 360, overflowY: 'auto' }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#475569', marginBottom: 4 }}>
                TABLATURA INTERATIVA CONVERTIDA (ALPHATAB SVG — BENDS, ALAVANCA, TREMOLO & COMPASSOS)
              </div>
              <div ref={previewAlphaRef} />
            </div>

            {showTexEditor && (
              <div className="card-subtle">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--accent)' }}>
                    Ajuste Fino (AlphaTex ao vivo — ex: 8.2&#123;b (0 4 0)&#125;.8 = casa 8 corda 2 bend&release 1 tom)
                  </span>
                  <button className="btn btn-sm btn-primary" onClick={handleSaveManualEdit} disabled={savingTex}>
                    <Save size={13} /> {savingTex ? 'Salvando...' : 'Salvar Ajuste'}
                  </button>
                </div>
                <textarea
                  className="input mono"
                  rows={6}
                  style={{ width: '100%', fontSize: 11.5, resize: 'vertical' }}
                  value={editTex}
                  onChange={(e) => setEditTex(e.target.value)}
                />
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 }}>
              <button
                className="btn btn-primary"
                onClick={() => {
                  onOpenInStudio({ ...resultTab, alphatex: editTex || resultTab.alphatex });
                  onClose();
                }}
              >
                <FileMusic size={15} /> Abrir no Estúdio TAB (Player SoundFont + Braço)
              </button>
              {resultTab.gp5_path && (
                <button className="btn btn-blue" onClick={() => onOpenGP8(resultTab.gp5_path!)}>
                  Abrir no Guitar Pro 8 (.gp5)
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
