package com.seslikitap.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable

private val DarkColorScheme = lightColorScheme(
    primary = androidx.compose.ui.graphics.Color(0xFF4F46E5),
    secondary = androidx.compose.ui.graphics.Color(0xFF9333EA)
)

@Composable
fun SesliKitapTheme(
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = DarkColorScheme,
        content = content
    )
}
