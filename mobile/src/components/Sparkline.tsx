import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Svg, Path } from 'react-native-svg';
import { Colors, Spacing } from '../theme';

interface Props {
    data: number[];
    width: number;
    height: number;
    color?: string;
    fillColor?: string;
}

const Sparkline: React.FC<Props> = ({
    data,
    width,
    height,
    color = Colors.accent,
    fillColor = Colors.accent + '20',
}) => {
    const values = data.filter((v) => Number.isFinite(v));
    if (values.length < 2 || width <= 0 || height <= 0) {
        return <View style={[{ width, height }, styles.placeholder]} />;
    }

    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;

    const points = values.map((value, index) => {
        const x = (index / (values.length - 1)) * width;
        const y = height - ((value - min) / range) * height;
        return {
            x: Number(x.toFixed(2)),
            y: Number(y.toFixed(2)),
        };
    });

    // SVG path requires explicit commands (M/L). Raw "x,y x,y" is invalid on iOS parser.
    const linePath = `M ${points.map((p) => `${p.x},${p.y}`).join(' L ')}`;
    const areaPath = `${linePath} L ${width},${height} L 0,${height} Z`;

    return (
        <Svg width={width} height={height}>
            <Path
                d={areaPath}
                fill={fillColor}
            />
            <Path
                d={linePath}
                fill="none"
                stroke={color}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </Svg>
    );
};

const styles = StyleSheet.create({
    placeholder: {
        backgroundColor: Colors.bgElevated,
        borderRadius: 4,
    },
});

export default Sparkline;
