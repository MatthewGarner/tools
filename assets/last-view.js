/* The view a reader chose, kept with this entry in the tab's history: a refresh comes back to it, and a link followed to another
   document does not. It is never saved as work and never put in the address. */
export const keepView = (view, more) => history.replaceState({...history.state, ...more, view}, '');
export const lastView = views => views.find(view => view === history.state?.view);
