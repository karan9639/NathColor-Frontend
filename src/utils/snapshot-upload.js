// The operator supplies the source date only when the report has no printed date.
// A current undated full opening may use an explicit, audited current-state confirmation.
export function snapshotUploadMetadata({ datedSnapshot, printedDate, operatorDate, confirmedOpeningBaseline = false }) {
    const reportAsOf = datedSnapshot ? printedDate || operatorDate || undefined : undefined;
    return {reportAsOf, ...(datedSnapshot && !reportAsOf && confirmedOpeningBaseline ? {baseline: 'confirmed-at-import'} : {})};
}

export function openingUploadMetadata({ mode, printedDate, operatorDate, reportUnit, confirmedOpeningBaseline }) {
    const archiveReference = mode === 'reference';
    const completeSnapshot = mode === 'complete';
    const date = snapshotUploadMetadata({datedSnapshot:true, printedDate, operatorDate, confirmedOpeningBaseline:completeSnapshot && confirmedOpeningBaseline});
    const unit = /^\(U-[123]\)$/.test(reportUnit || '');
    const allowed = archiveReference || (['complete','merge'].includes(mode) && unit && !!(date.reportAsOf || date.baseline));
    return {allowed, payload:{completeSnapshot, partialMerge:!completeSnapshot, reportUnit, ...date, requireActive:!archiveReference, archiveReference}};
}
