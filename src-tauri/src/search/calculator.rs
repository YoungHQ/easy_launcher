use super::{ActionKind, ResultKind, SearchResult};

pub(super) fn calculator_result(query: &str) -> Option<SearchResult> {
    let expression = normalize_calculator_query(query)?;
    let value = parse_expression(&expression)?;
    let formatted = format_number(value);

    Some(SearchResult {
        id: format!("calculator:{expression}"),
        title: format!("计算 {expression}"),
        subtitle: formatted,
        kind: ResultKind::Calculator,
        action: ActionKind::CopyText,
        source: "计算器".into(),
        score: 0.92,
        shortcut: Some("Enter".into()),
        file_metadata: None,
        icon_path: None,
    })
}

fn normalize_calculator_query(query: &str) -> Option<String> {
    let trimmed = query.trim();
    let expression = trimmed
        .strip_prefix('=')
        .or_else(|| trimmed.strip_prefix("calc "))
        .or_else(|| trimmed.strip_prefix("计算 "))
        .unwrap_or(trimmed)
        .trim();

    if expression.is_empty()
        || !expression
            .chars()
            .any(|character| character.is_ascii_digit())
        || !expression
            .chars()
            .any(|character| matches!(character, '+' | '-' | '*' | '/' | '(' | ')'))
        || !expression.chars().all(|character| {
            character.is_ascii_digit()
                || character.is_ascii_whitespace()
                || matches!(character, '.' | '+' | '-' | '*' | '/' | '(' | ')')
        })
    {
        return None;
    }

    Some(expression.split_whitespace().collect())
}

fn parse_expression(expression: &str) -> Option<f64> {
    let mut parser = CalculatorParser::new(expression);
    let value = parser.parse_sum()?;
    if parser.is_finished() && value.is_finite() {
        Some(value)
    } else {
        None
    }
}

fn format_number(value: f64) -> String {
    if (value.fract()).abs() < f64::EPSILON {
        return format!("{}", value as i64);
    }

    let formatted = format!("{value:.10}");
    formatted
        .trim_end_matches('0')
        .trim_end_matches('.')
        .to_string()
}

struct CalculatorParser<'a> {
    chars: Vec<char>,
    position: usize,
    _source: &'a str,
}

impl<'a> CalculatorParser<'a> {
    fn new(source: &'a str) -> Self {
        Self {
            chars: source.chars().collect(),
            position: 0,
            _source: source,
        }
    }

    fn parse_sum(&mut self) -> Option<f64> {
        let mut value = self.parse_product()?;

        loop {
            match self.peek() {
                Some('+') => {
                    self.position += 1;
                    value += self.parse_product()?;
                }
                Some('-') => {
                    self.position += 1;
                    value -= self.parse_product()?;
                }
                _ => return Some(value),
            }
        }
    }

    fn parse_product(&mut self) -> Option<f64> {
        let mut value = self.parse_factor()?;

        loop {
            match self.peek() {
                Some('*') => {
                    self.position += 1;
                    value *= self.parse_factor()?;
                }
                Some('/') => {
                    self.position += 1;
                    let divisor = self.parse_factor()?;
                    if divisor.abs() < f64::EPSILON {
                        return None;
                    }
                    value /= divisor;
                }
                _ => return Some(value),
            }
        }
    }

    fn parse_factor(&mut self) -> Option<f64> {
        match self.peek()? {
            '+' => {
                self.position += 1;
                self.parse_factor()
            }
            '-' => {
                self.position += 1;
                self.parse_factor().map(|value| -value)
            }
            '(' => {
                self.position += 1;
                let value = self.parse_sum()?;
                if self.peek()? != ')' {
                    return None;
                }
                self.position += 1;
                Some(value)
            }
            _ => self.parse_number(),
        }
    }

    fn parse_number(&mut self) -> Option<f64> {
        let start = self.position;
        let mut dot_count = 0;

        while let Some(character) = self.peek() {
            if character == '.' {
                dot_count += 1;
                if dot_count > 1 {
                    return None;
                }
                self.position += 1;
            } else if character.is_ascii_digit() {
                self.position += 1;
            } else {
                break;
            }
        }

        if start == self.position {
            return None;
        }

        self.chars[start..self.position]
            .iter()
            .collect::<String>()
            .parse::<f64>()
            .ok()
    }

    fn peek(&self) -> Option<char> {
        self.chars.get(self.position).copied()
    }

    fn is_finished(&self) -> bool {
        self.position == self.chars.len()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn calculator_respects_operator_precedence() {
        let result = calculator_result("1+2*3").expect("calculator result");

        assert_eq!(result.subtitle, "7");
    }

    #[test]
    fn calculator_supports_parentheses_and_decimal_values() {
        let result = calculator_result("(1.5+2.5)*2").expect("calculator result");

        assert_eq!(result.subtitle, "8");
    }

    #[test]
    fn calculator_rejects_invalid_expressions() {
        assert!(calculator_result("1/0").is_none());
        assert!(calculator_result("1+").is_none());
        assert!(calculator_result("code").is_none());
    }
}
