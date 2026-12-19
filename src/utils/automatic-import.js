// The server decides whether replacing a snapshot is safe. When a complete
// replacement would drop records, fall back to a non-destructive update.
export async function saveStockAutomatically(send, mode, isGreige) {
  try { return await send(mode); }
  catch (error) {
    if (!isGreige || mode !== 'complete' || error?.code !== 'STOCK_SHRINK_CONFIRM') throw error;
    const result = await send('merge');
    return {...result, message:'Stock updated. Missing balances retained for review.'};
  }
}
export async function saveOpeningAutomatically(send, metadata, isOpening) {
  try { return await send(metadata); }
  catch (error) {
    if (!isOpening || !metadata.completeSnapshot || !['OPENING_SHRINK_CONFIRM','OPENING_WINDOW_CONFIRM'].includes(error?.code)) throw error;
    const result = await send({...metadata,completeSnapshot:false,partialMerge:true});
    return {...result,message:'Job Cards updated. Older open work was kept. Generate the plan to check the saved reports.'};
  }
}
