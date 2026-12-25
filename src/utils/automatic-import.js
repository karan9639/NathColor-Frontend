export async function saveOpeningAutomatically(send, metadata, isOpening) {
  try { return await send(metadata); }
  catch (error) {
    if (!isOpening || !metadata.completeSnapshot || !['OPENING_SHRINK_CONFIRM','OPENING_WINDOW_CONFIRM'].includes(error?.code)) throw error;
    const result = await send({...metadata,completeSnapshot:false,partialMerge:true});
    return {...result,message:'Job Cards updated. Older open work was kept. Generate the plan to check the saved reports.'};
  }
}
