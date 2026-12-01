/* ==========================================================================
   businessRules.js - CENTRAL DE REGRAS DE NEGÓCIO E AUDITORIA (CORRIGIDO)
   ========================================================================== */

// 1. Trata e converte valores numéricos vindos da planilha
const parseNumber = (value) => {
    return parseFlexibleNumber(value)
};

// 2. Identifica se é um plano adicional ou um prospect novo
const isAdditionalPlan = (item, map = COLUMN_MAP) => {
    if (!item || !map) return false;

    // Criamos uma mini função local de normalizar para garantir que nunca quebre por escopo
    const localNormalize = (str) => String(str || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

    const plano = localNormalize(item[map.plano]);
    const campanha = localNormalize(item[map.campanha]);
    const canal = localNormalize(item[map.canal]);
    const invalidTerms = ["adicional"];

    return invalidTerms.some(term =>
        plano.includes(term) || campanha.includes(term) || canal.includes(term)
    );
};

const isNewProspect = (item, map = COLUMN_MAP) =>
    !isAdditionalPlan(item, map);

function isBusinessPlan(item) {
    const plan = String(item?.[COLUMN_MAP.plano] || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, " ")
        .trim();

    return plan.includes("PME") ||
        plan.includes("IP FIXO") ||
        plan.includes("TELEFONIA");
}

function getAcquisitionRankingRows(rows) {
    return (rows || []).filter(item =>
        !isAdditionalPlan(item, COLUMN_MAP)
    );
}

function isExcludedRankingCampaign(label) {
    const normalizedLabel = String(label || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim();

    return normalizedLabel === "taxa nao ofertada";
}

function getCampaignRankingRows(rows) {
    return getAcquisitionRankingRows(rows).filter(item =>
        !isExcludedRankingCampaign(item?.[COLUMN_MAP.campanha])
    );
}

function isExcludedRankingPlan(label) {
    const normalizedLabel = String(label || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim();

    return /\b(exclusiv[oa]s?|test(e|es|ando|ado)?|sem\s+plano|nenhum\s+plano|plano\s+nao\s+definido)\b/.test(normalizedLabel);
}

function getProspectStatusCategory(item) {
    const status = normalize(item?.[COLUMN_MAP.status])
    if (STATUS.won.includes(status)) return "won"
    if (STATUS.lost.includes(status)) return "lost"
    if (STATUS.aborted.includes(status)) return "aborted"
    if (STATUS.noViability.includes(status)) return "noViability"
    if (STATUS.inProgress.includes(status)) return "inProgress"
    if (isKnownValidLossReason(item) || isInadequateProspect(item)) return "lost"
    return "other"
}

function getNormalizedLossReasons(item) {
    return [
        item?.[COLUMN_MAP.status],
        item?.[COLUMN_MAP.descricao],
        item?.[COLUMN_MAP.motivoPerda]
    ].map(value => normalize(value)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[–—−]/g, "-")
        .replace(/[^a-z0-9]+/g, " ")
        .trim())
}

const VALID_LOSS_REASON_VALUES = new Set([
    "perdemos interacao",
    "perdemos taxa",
    "perdemos outros"
])

const INVALID_LOSS_REASON_VALUES = new Set([
    "perdemos adequacao"
])

function isKnownValidLossReason(item) {
    return getNormalizedLossReasons(item).some(reason =>
        VALID_LOSS_REASON_VALUES.has(reason)
    )
}

function isInadequateProspect(item) {
    return getNormalizedLossReasons(item).some(reason =>
        INVALID_LOSS_REASON_VALUES.has(reason)
    )
}

function isNoStartProspect(item) {
    const reasons = getNormalizedLossReasons(item)
    return reasons.some(reason =>
        ["nao iniciou", "perdemos nao iniciou"].includes(reason)
    )
}

function isDelinquentFormerClientProspect(item) {
    const reasons = getNormalizedLossReasons(item)
    return reasons.some(reason =>
        ["ex cliente inadimplente", "perdemos ex cliente inadimplente"].includes(reason)
    )
}

function isTreatedLossProspect(item) {
    return getProspectStatusCategory(item) === "lost" &&
        !isNoStartProspect(item) &&
        !isDelinquentFormerClientProspect(item) &&
        !isInadequateProspect(item)
}

function isGeneralLossProspect(item) {
    const category = getProspectStatusCategory(item)
    return ["lost", "aborted", "noViability"].includes(category) ||
        isNoStartProspect(item) ||
    isDelinquentFormerClientProspect(item) ||
    isInadequateProspect(item)
}

function isValidProspect(item) {
    return !["noViability", "aborted"].includes(getProspectStatusCategory(item)) &&
        !isNoStartProspect(item) &&
    !isDelinquentFormerClientProspect(item) &&
    !isInadequateProspect(item)
}

// Uma venda é real quando o contrato está em um status válido e possui valor.
const isRealWonSale = (item, COLUMN_MAP) => {
    const contractCategory = getContractStatusCategory(item)
    if (contractCategory === "cancelled" || contractCategory === "withdrawn") return false
    const contractStatus = normalize(String(item?.[COLUMN_MAP.statusContrato] || ""));
    const hasActiveContract = STATUS.contractActive.includes(contractStatus);

    const price = parseNumber(item[COLUMN_MAP.valorContrato]);
    const hasPrice = price > 0;

    return hasActiveContract && hasPrice;
};