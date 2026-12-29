// "auto" lets the server decide from the saved cards whether the report lists every open Job Card.
export function openingUploadMetadata({ mode, reportDate, reportUnit }) {
    const archiveReference = mode === 'reference';
    const unit = /^\(U-[123]\)$/.test(reportUnit || '');
    return {
        allowed: !!reportDate && (archiveReference || unit),
        payload: {
            ...(mode === 'auto' ? {reportScope:'auto'} : {completeSnapshot:mode === 'complete', partialMerge:mode !== 'complete'}),
            // Choosing the full report by hand is the answer to a much shorter list than the saved one.
            confirmShrink:mode === 'complete',
            reportUnit, reportAsOf:reportDate || undefined, requireActive:!archiveReference, archiveReference,
        },
    };
}
