// Initialize React Native globals first.
import 'react-native/Libraries/Core/InitializeCore';

// Import Expo after React Native initialization.
import { registerRootComponent } from 'expo';

import App from './App';

// Register the root component.
registerRootComponent(App);