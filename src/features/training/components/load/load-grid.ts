/**
 * The load grid's (`LoadGrid`) one constant. The grid lays its pills out in
 * REAL rows of `GRID_COLUMNS` — a wrap decides its rows by the phone's width
 * and font scale, so the same rack would break differently on every phone.
 */

/**
 * Pills per row: five of at least 44 dp (with their 7 dp gaps) fit the 280 dp
 * a 320 dp phone leaves inside a sheet.
 */
export const GRID_COLUMNS = 5;
