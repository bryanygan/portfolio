// A dropped connection shouldn't cost the visitor half the room, so ask again,
// a little later each time, before giving up.
export async function retry<T>(job: () => Promise<T>, waits = [500, 2000]): Promise<T> {
  for (const wait of waits) {
    try { return await job(); } catch { await new Promise(done => setTimeout(done, wait)); }
  }
  return job();
}
