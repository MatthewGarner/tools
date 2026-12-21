import {offer} from './recent-ui.js';
import {visualType as mount} from './visual-type.js';

export function visualType(options){
  const open = mount(options);
  offer({items:{'figure-fonts':open}});
}
