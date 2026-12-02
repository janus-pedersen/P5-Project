import { createTheme, Drawer, Menu, Tooltip } from '@mantine/core';

export const theme = createTheme({
    respectReducedMotion: true,
    primaryColor: 'fleetGreen',
    primaryShade: { light: 7, dark: 4 },
    components: {
        Drawer: Drawer.extend({ defaultProps: { transitionProps: { duration: 200, timingFunction: 'ease' } } }),
        Menu: Menu.extend({ defaultProps: { transitionProps: { transition: 'pop', duration: 160 } } }),
        Tooltip: Tooltip.extend({ defaultProps: { transitionProps: { transition: 'fade', duration: 140 } } })
    },
    colors: {
        fleetGreen: ['#e7f6ec', '#d2ebd9', '#a7d6b3', '#78c18d', '#52af6d', '#3aa45a', '#2c974f', '#218443', '#18743a', '#0a632f']
    }
});
