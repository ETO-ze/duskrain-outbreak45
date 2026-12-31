import '../../../../client/portal-controls.css';
import {startDrill} from '../../drill/app.mjs';
window.dispatchEvent(new Event('toy-started'));
void startDrill('siege');
