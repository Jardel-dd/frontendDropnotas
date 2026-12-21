'use client';
import './styles.css';
import api from '@/app/services/api';
import '@/app/styles/styledGlobal.css';
import LoadingScreen from '@/app/loading';
import { Divider } from 'primereact/divider';
import { PrimeReactContext } from 'primereact/api';
import { LayoutContext } from '@/layout/context/layoutcontext';
import { useContext, useEffect, useCallback, useRef, useState } from 'react';
import BTNPGCreatedAll from '@/app/components/buttonsComponent/btnCreatedAll/btn-created-all';
import { updateStoredUserThemePreferences } from '@/app/utils/themePreferences';
import { Messages } from '@/app/components/messages/GlobalMessages';

type ThemeHttpLog = {
    etapa: 'requisicao' | 'resposta';
    method: 'PATCH';
    endpoint: '/configuracao/cor';
    authentication?: string;
    valores_enviados?: {
        esquema_cor: string;
        usar_cor_primaria: boolean;
    };
    status?: number;
    success?: boolean;
    retorno?: unknown;
};

const AppConfig = () => {
    const { layoutConfig, setLayoutConfig } = useContext(LayoutContext);
    const { changeTheme } = useContext(PrimeReactContext);
    const [isLoading, setIsLoading] = useState(false);
    const [isThemeChanging, setIsThemeChanging] = useState(false);
    const [loadingBtnSaveLayout, setLoadingBtnSaveLayout] = useState(false);
    const [selectedComponentTheme, setSelectedComponentTheme] = useState(layoutConfig.componentTheme);
    const [themeHttpHistory, setThemeHttpHistory] = useState<ThemeHttpLog[]>([]);
    const msgs = useRef<Messages | null>(null);

    const componentThemes = [
        { name: 'indigo', color: '#3F51B5' },
        { name: 'blue', color: '#2196F3' },
        { name: 'green', color: '#4CAF50' },
        { name: 'deeppurple', color: '#673AB7' },
        { name: 'orange', color: '#FF9800' },
        { name: 'cyan', color: '#00BCD4' },
        { name: 'yellow', color: '#FFB340' },
        { name: 'pink', color: '#E91E63' },
        { name: 'purple', color: '#9C27B0' },
        { name: 'lime', color: '#CDDC39' }
    ];

    const handleThemeSelect = (componentTheme: string) => {
        console.log('[Configuracoes/Geral] Tema selecionado:', componentTheme);
        console.log('[Configuracoes/Geral] Tema atual antes da troca:', layoutConfig.componentTheme);

        if (componentTheme === selectedComponentTheme) {
            console.log('[Configuracoes/Geral] Tema ja estava selecionado. Nenhuma troca necessaria.');
            return;
        }

        setSelectedComponentTheme(componentTheme);

        if (!changeTheme) {
            console.warn('[Configuracoes/Geral] changeTheme indisponivel. Atualizando apenas o estado local.');
            setLayoutConfig((prevState) => ({
                ...prevState,
                componentTheme,
                theme: componentTheme
            }));
            return;
        }

        setIsLoading(true);
        setIsThemeChanging(true);
        changeTheme(layoutConfig.componentTheme, componentTheme, 'theme-link', () => {
            console.log('[Configuracoes/Geral] Preview do tema aplicado:', componentTheme);
            setLayoutConfig((prevState) => ({
                ...prevState,
                componentTheme,
                theme: componentTheme
            }));
            setTimeout(() => {
                setIsLoading(false);
                setIsThemeChanging(false);
            }, 500);
        });
    };

    const applyScale = useCallback(() => {
        document.documentElement.style.fontSize = layoutConfig.scale + 'px';
    }, [layoutConfig.scale]);

    useEffect(() => {
        applyScale();
    }, [applyScale]);

    useEffect(() => {
        setSelectedComponentTheme(layoutConfig.componentTheme);
    }, [layoutConfig.componentTheme]);

    useEffect(() => {
        if (layoutConfig.colorScheme === 'dark' && layoutConfig.layoutTheme !== 'colorScheme') {
            console.log('[Configuracoes/Geral] Modo dark ativo. Cor primaria desabilitada e layoutTheme ajustado para colorScheme.');
            setLayoutConfig((prev) => ({
                ...prev,
                layoutTheme: 'colorScheme'
            }));
        }
    }, [layoutConfig.colorScheme, layoutConfig.layoutTheme, setLayoutConfig]);

    useEffect(() => {
        console.log('[Configuracoes/Geral] Estado atual do layout:', {
            colorScheme: layoutConfig.colorScheme,
            componentTheme: layoutConfig.componentTheme,
            selectedComponentTheme,
            layoutTheme: layoutConfig.layoutTheme,
            usar_cor_primaria: layoutConfig.colorScheme !== 'dark' && layoutConfig.layoutTheme === 'primaryColor',
            historico_http: themeHttpHistory
        });
    }, [layoutConfig.colorScheme, layoutConfig.componentTheme, layoutConfig.layoutTheme, selectedComponentTheme, themeHttpHistory]);

    const handleSave = async () => {
        try {
            setLoadingBtnSaveLayout(true);

            const usarCorPrimaria = layoutConfig.colorScheme !== 'dark' && layoutConfig.layoutTheme === 'primaryColor';

            const payload = {
                esquema_cor: selectedComponentTheme,
                usar_cor_primaria: usarCorPrimaria
            };
            const themeHttpRequest: ThemeHttpLog = {
                etapa: 'requisicao',
                method: 'PATCH',
                endpoint: '/configuracao/cor',
                authentication: 'Bearer [token oculto]',
                valores_enviados: payload
            };

            setThemeHttpHistory((history) => [...history, themeHttpRequest]);

            console.info('[Tema] Salvando configuracao de cores', {
                method: 'PATCH',
                endpoint: '/configuracao/cor',
                authentication: 'Bearer [token oculto] (inserido pelo cliente API)',
                modo_atual: layoutConfig.colorScheme,
                valores_enviados: payload
            });

            const response = await api.patch('/configuracao/cor', payload);
            const themeHttpResponse = {
                etapa: 'resposta' as const,
                method: 'PATCH' as const,
                endpoint: '/configuracao/cor' as const,
                status: response.status,
                success: response.status === 200 || response.status === 204,
                retorno: response.status === 204 ? '[sem conteudo]' : response.data
            };

            setThemeHttpHistory((history) => [...history, themeHttpResponse]);

            console.info('[Tema] Resultado do salvamento de cores', {
                ...themeHttpResponse,
                tema_retorno: {
                    tema_componente: response.data?.tema_componente ?? layoutConfig.colorScheme,
                    esquema_cor: response.data?.esquema_cor ?? selectedComponentTheme,
                    usar_cor_primaria: response.data?.usar_cor_primaria ?? usarCorPrimaria
                },
            });

            if (response.status === 204) {
                msgs.current?.show({
                    severity: 'success',
                    summary: 'Sucesso:',
                    detail: 'Tema salvo com sucesso.'
                });
            }

            updateStoredUserThemePreferences({
                componentTheme: selectedComponentTheme
            });

            setLayoutConfig((prevState) => ({
                ...prevState,
                componentTheme: selectedComponentTheme,
                theme: selectedComponentTheme,
                layoutTheme: usarCorPrimaria ? 'primaryColor' : 'colorScheme'
            }));

            console.log('[Configuracoes/Geral] Configuracao salva com sucesso.');
        } catch (error: any) {
            setThemeHttpHistory((history) => [...history, {
                etapa: 'resposta',
                method: 'PATCH',
                endpoint: '/configuracao/cor',
                status: error.response?.status ?? 0,
                success: false,
                retorno: error.response?.data ?? error.message ?? '[falha sem resposta HTTP]'
            }]);
            console.error('[Configuracoes/Geral] Erro ao salvar configuracao de cor:', error);

            if (error.response) {
                console.error('[Configuracoes/Geral] Status do erro:', error.response.status);
                console.error('[Configuracoes/Geral] Corpo do erro:', error.response.data);
            }
        } finally {
            setLoadingBtnSaveLayout(false);
        }
    };

    const isPrimaryColorEnabled = layoutConfig.colorScheme !== 'dark' && layoutConfig.layoutTheme === 'primaryColor';

    return (
        <>
            <Messages ref={msgs} className="custom-messages" />
            {isLoading && <LoadingScreen loadingText="Carregando cor do tema..." overlayOpacity={1} />}
            <div className="card styled-container-main-all-routes">
                    <div className="mb-4 lg:mb-0 custom-container">
                        {/* <Divider align="center" className="form-divider">
                            <span>Aparencia do Sistema</span>
                        </Divider>
                        <div className="field primary-color-switch-row">
                            <InputSwitch
                                inputId="primaryColorSwitch"
                                checked={isPrimaryColorEnabled}
                                onChange={(e) => {
                                    const checked = Boolean(e.value ?? e.checked);
                                    setLayoutConfig((prev) => ({
                                        ...prev,
                                        layoutTheme: checked ? 'primaryColor' : 'colorScheme'
                                    }));
                                }}
                                disabled={layoutConfig.colorScheme === 'dark'}
                            />
                            <label
                                className="primary-color-switch-label"
                                htmlFor="primaryColorSwitch"
                            >
                                Cor Primaria (Somente no modo claro)
                            </label>
                        </div> */}
                        <Divider align="center" className="form-divider">
                            <span>Modo de cores</span>
                        </Divider>
                        <div className="flex flex-wrap gap-3 p-2">
                            {componentThemes.map((t, i) => (
                                <div key={i}>
                                    <div
                                        style={{
                                            cursor: 'pointer'
                                        }}
                                        onClick={() => handleThemeSelect(t.name)}
                                        title={t.name}
                                    >
                                        <a
                                            className="inline-flex justify-content-center align-items-center w-2rem h-2rem border-round"
                                            style={{
                                                backgroundColor: t.color
                                            }}
                                        >
                                            {selectedComponentTheme === t.name && (
                                                <span className="check flex align-items-center justify-content-center">
                                                    <i className="pi pi-check text-white"></i>
                                                </span>
                                            )}
                                        </a>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                <div
                    className="StyleContainer-btn-Created"
                    style={{
                        display: 'flex',
                        alignItems: 'flex-end',
                        marginTop: 'auto'
                    }}
                >
                    <BTNPGCreatedAll onClick={handleSave} icon="" label={loadingBtnSaveLayout ? 'Salvando...' : isThemeChanging ? 'Aplicando tema...' : 'Salvar'} disabled={loadingBtnSaveLayout || isThemeChanging} />
                </div>
            </div>
        </>
    );
};

export default AppConfig;
