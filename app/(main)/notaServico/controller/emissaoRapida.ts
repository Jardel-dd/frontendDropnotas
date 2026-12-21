const EMISSAO_RAPIDA_NFSE_DATE_KEY = 'notaServico.emissaoRapidaAtivaEm';

const getCurrentLocalDateKey = () => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
};

/** A preferencia e valida somente ate o fim do dia no fuso horario do usuario. */
export const isEmissaoRapidaNfseAtivaHoje = () => {
    if (typeof window === 'undefined') {
        return false;
    }

    const activeDate = window.localStorage.getItem(EMISSAO_RAPIDA_NFSE_DATE_KEY);
    const today = getCurrentLocalDateKey();

    if (activeDate && activeDate !== today) {
        window.localStorage.removeItem(EMISSAO_RAPIDA_NFSE_DATE_KEY);
    }

    return activeDate === today;
};

export const setEmissaoRapidaNfseAtivaHoje = (enabled: boolean) => {
    if (typeof window === 'undefined') {
        return;
    }

    if (enabled) {
        window.localStorage.setItem(EMISSAO_RAPIDA_NFSE_DATE_KEY, getCurrentLocalDateKey());
        return;
    }

    window.localStorage.removeItem(EMISSAO_RAPIDA_NFSE_DATE_KEY);
};

export const clearEmissaoRapidaNfse = () => {
    if (typeof window === 'undefined') {
        return;
    }

    window.localStorage.removeItem(EMISSAO_RAPIDA_NFSE_DATE_KEY);
};
