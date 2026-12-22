let unsaved = false;

export const setUnsaved = (value: boolean) => { unsaved = value; };

/** True when nothing would be lost, or the admin accepts losing it. */
export const mayLeave = () => !unsaved || window.confirm("Leave without saving? Your changes will be lost.");
