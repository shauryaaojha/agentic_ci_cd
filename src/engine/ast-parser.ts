import * as ts from 'typescript';

/**
 * Extracts a lightweight structural summary of the file using the TypeScript AST.
 * This provides the LLM with "Semantic Context" (e.g. knowing which class or interface is impacted).
 */
export function extractASTDefinitions(sourceCode: string, filename: string): string {
  if (!filename.endsWith('.ts') && !filename.endsWith('.js') && !filename.endsWith('.tsx') && !filename.endsWith('.jsx')) {
    return ''; // Only TS/JS supported for semantic AST context right now
  }

  const sourceFile = ts.createSourceFile(
    filename,
    sourceCode,
    ts.ScriptTarget.Latest,
    true
  );

  const structures: string[] = [];

  function visit(node: ts.Node) {
    if (ts.isClassDeclaration(node) && node.name) {
      structures.push(`Class: ${node.name.text}`);
    } else if (ts.isInterfaceDeclaration(node) && node.name) {
      structures.push(`Interface: ${node.name.text}`);
    } else if (ts.isFunctionDeclaration(node) && node.name) {
      structures.push(`Function: ${node.name.text}`);
    } else if (ts.isTypeAliasDeclaration(node) && node.name) {
      structures.push(`Type: ${node.name.text}`);
    } else if (ts.isMethodDeclaration(node) && ts.isIdentifier(node.name)) {
      structures.push(`  Method: ${node.name.text}`);
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);

  if (structures.length === 0) return '';
  return `### Semantic Symbols in ${filename}\n` + structures.join('\n') + '\n';
}
