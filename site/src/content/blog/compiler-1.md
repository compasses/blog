---
title: "编译器优化 Part 1：Toolchains"
description: "学习编译器知识，提高代码性能和效率。"
pubDate: 2026-12-05
tags: ["编译器", "优化"]
---

一直都想深入学习下编译器的理论知识，一来是因为最近几年都是在做性能优化相关的工作，写的代码和最终生成的机器代码中间隔着编译器，是个黑盒。
总想搞清楚内部的原理和实现，这样也能更好的理解和优化代码。但是现在是 AI 时代了，看到很多人讲未来的代码都是黑盒的，我起码现在是非常不同意这点的，AI 可以极大的提升代码效率，但是代码的运行和实现在研发人员头上不能越来越**黑盒**。反倒是在 AI 的帮助下，应该越来越**白**。
自己几次想深入学习 LLVM 但总是感觉无从下手，虽然平时工作无时无刻都在用 LLVM，性能优化还用了 JIT ，还有一个数据库 LingoDB 都是建立在 MLIR之上的，纯编译器技术的使用，MLIR 也是一个很有趣的技术，是跟 LLVM 深度结合的。编译器跟数据库结合一直以来也都是一个研究方向。

机缘巧合看到了俄罗斯的一名非常资源的编译器研究人员：Konstantin Vladimirov的课程，决定深入学习下。课程的YouTube链接是：[编译器优化](https://www.youtube.com/watch?v=shvOI7SQ3q4&list=PL3BR09unfgcjBG1H9xRUesaQX6nCsobs1)，虽然都是俄语的，但有 AI帮助可以翻译学习，也是因为自身经常看俄罗斯开发人员的代码（ClickHouse 社区），感觉俄罗斯人的工程技术都比较扎实，务实钻研的风格一直以来都是我学习的榜样，他们也有很多技术社区，非常的 solid，总是能学习到很多新东西。所以相信这个课程不会让我失望。好，那就正文开始吧。


第一节讲的是 ToolChains，全面介绍了编译器的工作原理，编译器本身是工具链的一部分，主要是完成翻译的工作，其他的需要其他工具的配合完成。如下图所示：
![toolchain](../imgs/toolchains1.png)
Konstantin 也有一个专门讲解 Toolchains 的课程：
[Toolchains](https://www.youtube.com/watch?v=335ylTUlyng&list=PL3BR09unfgchnggx7IJuSU57mxjMhrSaq)，有时间也需要专门学习下。
Compiler主要负责将高级语言翻译为对应平台的机器码，然后交给汇编器、连接器等生成可执行文件。编译器完成高级语言的翻译是基本的工作，另外一个重要的工作是优化机器码，以提高代码的性能和效率。这里展开说明下，编译器生成的机器码，交给汇编器：Assembler，汇编器会生成 Object File，并收集编码数据、只读数据、代码等，更重要的是 Relocations。接下来 Object File交给链接器：Linker。Linker 的工作就是 Linking，将 Object File里面的 Relocations部分完成重定位。
编译器内部主要做了啥：
![toolchain](../imgs/toolchains2.png)
首先，词法分析，预处理，语法分析，然后是句法分析和语义分析，产生 High Level IR，High Level IR 是编译器内部的中间表示，经过独立机器的优化，最后生成对应的机器码。High Level IR 和 机器独立优化是这个课程重点要深入探讨的内容。


下面一个例子来说明编译器的输出和优化的效果：

```cpp
int sum(int n) {
    if (n == 1)
        return 1;
    return n + sum(n - 1);
}
```

两大编译器的汇编输出不相同，课程里面用的是 RISC-V 架构，这里就用比较熟悉的X86架构来说明：

<div class="code-columns">

```asm
sum(int):
    xor     eax, eax
    cmp     edi, 1
    je      .L8
.L2:
    add     eax, edi
    sub     edi, 1
    cmp     edi, 1
    jne     .L2
    add     eax, 1
    ret
.L8:
    mov     eax, 1
    ret
```

```asm
sum(int):
    mov     eax, 1
    cmp     edi, 1
    je      .LBB0_2
    lea     eax, [rdi - 1]
    lea     ecx, [rdi - 2]
    imul    eax, ecx
    add     eax, edi
    add     edi, -3
    imul    rdi, rcx
    shr     rdi
    sub     eax, edi
    inc     eax
.LBB0_2:
    ret
```
</div>

从上面的指令结果看，不同编译器生成的指令不同，这是由于编译器优化策略不同导致的。C++语言的规范中，没有要求编译器必须生成相同的指令，而是要求编译器在优化时，要符合 C++ 语言的语义。这里的语义如何理解，就是说，程序的执行符合 C++ 语言的语义，外部可观察的行为一致，像 C++语言规范定义的抽象机器执行一样。这样的限定下，就给了编译器很大的自由发挥空间。从上面的例子也能看出，GCC 将这个 sum 函数变成了 loop 方式计算，而 Clang 将其改成了计算表达式：

$$
\begin{aligned}
&n + (n-1)(n-2) - \frac{(n-2)(n-3)}{2} + 1 \\
&= n + (n^2-3n+2) - \frac{n^2-5n+6}{2} + 1 \\
&= \frac{n^2+n}{2}
\end{aligned}
$$

接下来看一个涉及Memory操作的例子：

```cpp
int memory_original(int *a, double *d, int n) {
    for (int i = 1; i < n; ++i) {
        d[2] = 1.0;
        a[i] += i * i;
    }
    return d[a[0]];
}
```

一般来说，编译器要操作 Memory，有三种情况：
1. 代码中明确需要访问 Memory，例如上面的代码：d[2] = 1.0;
2. 编译器发生了寄存器溢出，编译器自身发生了内存操作，这种一般会让程序性能下降明显，这种情况还一般发生在循环中，或者说出现 Memory 访问的情况，一般在 Loop 中出现；
3. ABI的要求，调用约定，如果寄存器不够保存所需要的所有参数的时候，编译器会将参数保存到内存中，导致内存操作。

上述代码通过命令：
```bash
clang++ --target=x86_64-unknown-linux-gnu -O2 -fno-vectorize -fno-slp-vectorize -fno-unroll-loops -S -masm=intel memory.cpp -o memory-clang-simple.s
```
生成的汇编代码如下：

```asm
	.intel_syntax noprefix
	.file	"memory.cpp"
	.text
	.globl	_Z15memory_originalPiPdi        # -- Begin function _Z15memory_originalPiPdi
	.p2align	4
	.type	_Z15memory_originalPiPdi,@function
_Z15memory_originalPiPdi:               # @_Z15memory_originalPiPdi
	.cfi_startproc
# %bb.0:                                # %entry
	cmp	edx, 2
	jl	.LBB0_4
# %bb.1:                                # %for.body.lr.ph
	mov	eax, edx
	mov	ecx, 1
	.p2align	4
.LBB0_2:                                # %for.body
                                        # =>This Inner Loop Header: Depth=1
	mov	edx, ecx
	imul	edx, ecx
	add	dword ptr [rdi + 4*rcx], edx
	inc	rcx
	cmp	rax, rcx
	jne	.LBB0_2
# %bb.3:                                # %for.cond.for.cond.cleanup_crit_edge
	movabs	rax, 4607182418800017408    # 1.0
	mov	qword ptr [rsi + 16], rax       # d[2] = 1.0
.LBB0_4:                                # %for.cond.cleanup
	movsxd	rax, dword ptr [rdi]
	cvttsd2si	eax, qword ptr [rsi + 8*rax]
	ret
.Lfunc_end0:
	.size	_Z15memory_originalPiPdi, .Lfunc_end0-_Z15memory_originalPiPdi
	.cfi_endproc
                                        # -- End function
	.ident	"clang version 22.1.8 (https://github.com/llvm/llvm-project.git ca7933e47d3a3451d81e72ac174dcb5aa28b59d1)"
	.section	".note.GNU-stack","",@progbits
	.addrsig
```

从生成的汇编代码看，循环体中的 Memory 操作：**d[2] = 1.0;** 放在了循环体的结束位置。其实编译器这里有两个选择，一个是放在循环体的开始位置，一个是放在循环体的结束位置。G++ 和 Clang 都选择了放在循环体的结束位置。这里有一个优化原则起了作用：**Load eary, Store late**，如何比较好的理解这个可能需要后面的课程来加深理解。这里需要关注的是这样的改变是不是符合语义，这里涉及到一个别名的问题，如何编译时加上 **-fno-strict-aliasing**，还会有这个优化吗？
```asm
    movabs  rdx, 4607182418800017408  ; 常量准备仍在循环外

.Lloop:
    mov     qword ptr [rsi + 16], rdx ; 每轮执行 d[2] = 1.0

    mov     r8d, ecx
    imul    r8d, ecx
    add     dword ptr [rdi + 4*rcx], r8d
    inc     rcx
    cmp     rax, rcx
    jne     .Lloop
```
答案是不会了，循环体会每次执行这个赋值操作。编译器的严格别名原则，会认为不同类型的指针访问不是访问相同的内存，例如：
```cpp
int foo(int *a, double *d, int n);
double *d = (double *)(&arr[0]);
int arr[10] = { some initializer };
foo(arr, d, 10); // this function will be optimized, as if arr and d do not overlap!
```
这样来调用代码的时候，编译器会认为 arr 和 d 是不同的内存，会进行循环内外提代码的优化，这种用法违背了严格别名原则，最终会导致 undefined behavior 即 UB。PPT 里面有这样一句话 ：**For the optimizer, undefined behavior does not exist.**，编译器里面的优化器只会满足符合程序定义的执行行为，触发 UB 的代码或者指令，对优化器没有约束。编译器有时会发出 warning，但并不保证识别出所有的 UB 行为，UB sanitizer 就是用来专门识别这种风险的静态分析工具。

在上面 Inside Compiler 部分总体介绍了 Compiler 的主要功能。细化下来，Compiler 包括前端和后端，前端包括词法分析、预处理、语法分析、句法分析和语义分析，语义分析后是 High Level IR 生成，后端包括HIR optimization，LIR construction，LIR optimization，Code generation生成。

前端有几个有意思的点，例如 ast-dump，用一个简单的函数说明：
```c
int myabs(int x) {
    return x < 0 ? -x : x;
}

// clang -Xclang -ast-dump -fsyntax-only myabs.c
```

用上述命令可以看到整个程度的结构：

```
`-FunctionDecl 0xaad129e48 </myabs.c:1:1, line:3:1> line:1:5 myabs 'int (int)'
  |-ParmVarDecl 0xaad129d70 <col:11, col:15> col:15 used x 'int'
  `-CompoundStmt 0xaad176090 <col:18, line:3:1>
    `-ReturnStmt 0xaad176080 <line:2:5, col:25>
      `-ConditionalOperator 0xaad176050 <col:12, col:25> 'int'
        |-BinaryOperator 0xaad129f98 <col:12, col:16> 'int' '<'
        | |-ImplicitCastExpr 0xaad129f80 <col:12> 'int' <LValueToRValue>
        | | `-DeclRefExpr 0xaad129f40 <col:12> 'int' lvalue ParmVar 0xaad129d70 'x' 'int'
        | `-IntegerLiteral 0xaad129f60 <col:16> 'int' 0
        |-UnaryOperator 0xaad176000 <col:20, col:21> 'int' prefix '-'
        | `-ImplicitCastExpr 0xaad129fd8 <col:21> 'int' <LValueToRValue>
        |   `-DeclRefExpr 0xaad129fb8 <col:21> 'int' lvalue ParmVar 0xaad129d70 'x' 'int'
        `-ImplicitCastExpr 0xaad176038 <col:25> 'int' <LValueToRValue>
          `-DeclRefExpr 0xaad176018 <col:25> 'int' lvalue ParmVar 0xaad129d70 'x' 'int'
```

**DeclRefExpr** 表示引用一个已声明的变量，并看到变量的类型，和值的类别。也可以看到整个函数体 CompoundStmt 的结构。里面的**LValueToRValue**指的是从表示对象的左值转换为读取改对象所得的值。

AST 能够展示一些源码中看不到的操作信息，例如下面的这个例子：
```cpp
int materialize() {
    const int &value = 0;
    return value;
}

clang++ -Xclang -ast-dump -fsyntax-only materialize.cpp
```
AST 结构：
```
`-FunctionDecl 0x841121e88 <materialize.cpp:1:1, line:4:1> line:1:5 materialize 'int ()'
  `-CompoundStmt 0x84116f1c0 <col:19, line:4:1>
    |-DeclStmt 0x84116f160 <line:2:5, col:25>
    | `-VarDecl 0x84116f000 <col:5, col:24> col:16 used value 'const int &' cinit
    |   `-ExprWithCleanups 0x84116f100 <col:24> 'const int' lvalue
    |     `-MaterializeTemporaryExpr 0x84116f0a0 <col:24> 'const int' lvalue extended by Var 0x84116f000 'value' 'const int &'
    |       `-ImplicitCastExpr 0x84116f088 <col:24> 'const int' <NoOp>
    |         `-IntegerLiteral 0x84116f068 <col:24> 'int' 0
    `-ReturnStmt 0x84116f1b0 <line:3:5, col:12>
      `-ImplicitCastExpr 0x84116f198 <col:12> 'int' <LValueToRValue>
        `-DeclRefExpr 0x84116f178 <col:12> 'const int' lvalue Var 0x84116f000 'value' 'const int &'
```
这里可以看到**MaterializeTemporaryExpr** 表示将临时变量转换为 lvalue，延长了其生命周期。
写这篇博客的过程看到了这个文章：[Named Return Value Optimization (NRVO) from the compilers' perspective](https://thisnotes.dev/blog/nrvo/)，NRVO 的优化不是发生在 IR 阶段，而是在前端的语义分析阶段。

<div class="code-columns">

```
struct S { int  x = 0;};

S f() {
    S s;
    s.x = 100;
    return s;
}

int main() {}
```

<pre><code>|-FunctionDecl &lt;line:3:1, line:7:1&gt; line:3:3 f 'S ()' external-linkage
| `-CompoundStmt &lt;col:7, line:7:1&gt;
|   |-DeclStmt &lt;line:4:5, col:8&gt;
|   | `-VarDecl &lt;col:5, col:7&gt; col:7 used s 'S' nrvo callinit
|   |   `-CXXConstructExpr &lt;col:7&gt; 'S' 'void () noexcept'
|   |-BinaryOperator &lt;line:5:5, col:11&gt; 'int' lvalue '='
|   | |-MemberExpr &lt;col:5, col:7&gt; 'int' lvalue .x 0x15ecffd0
|   | | `-DeclRefExpr &lt;col:5&gt; 'S' lvalue Var 0x15ed0288 's' 'S'
|   | `-IntegerLiteral &lt;col:11&gt; 'int' 100
<span class="ast-highlight">|   `-ReturnStmt &lt;line:6:5, col:12&gt; nrvo_candidate(Var 0x15ed0288 's' 'S')
|     `-CXXConstructExpr &lt;col:12&gt; 'S' 'void (S &amp;&amp;) noexcept'</span>
|       `-ImplicitCastExpr &lt;col:12&gt; 'S' xvalue &lt;NoOp&gt;
|         `-DeclRefExpr &lt;col:12&gt; 'S' lvalue Var 0x15ed0288 's' 'S'
`-FunctionDecl &lt;line:9:1, col:13&gt; col:5 main 'int ()' external-linkage
  `-CompoundStmt &lt;col:12, col:13&gt;
</code></pre>

</div>

可以从 AST 中看到，**ReturnStmt** 旁边有个nrvo_candidate的注释，这是 NRVO 优化的标志。接下来从 AST 出发，就是要生成 High Level IR。课程中的 HIR 是简单三地址码形式。例如:
```
a = x[i] % 2  => tmp = x + i; tmp2 = *tmp; a = tmp2 % 2;
```
简单来说，三地址就是只会存在三个操作数，分别是：
- 结果`result`
- 左操作数`operand1`
- 右操作数`operand2`
所以翻译的时候，类似 AST 的结构形式，从内到外翻译即可。课程最后留了个练习，这里也以这个练习结尾吧。

```cpp
int sumeven(int *x, int n)
{
    int sum = 0;
    for (int i = 0; i < n; ++i)
        if ((x[i] % 2) == 0)
            sum += x[i];
    return sum;
}
```
HIR 形式：
```
int sumeven(int *x, int n)
{
    BB1: sum = 0; i = 0;
         if (n < 1) goto BB5 else goto BB2;
    BB2:
        tmp = x + i;
        tmp2 = *tmp;
        odd = tmp2 % 2;
        if (odd != 0) goto BB4; else goto BB3;
    BB3:
        tmp = x + i;
        tmp2 = *tmp;
        sum = sum + tmp2;
        goto BB4;
    BB4:
        i = i + 1;
        if (i < n) goto BB2 else goto BB5;
    BB5: return sum;
}
```

综上第一课的主要内容，讲师游刃有余的讲了这么多，主要是概括性的，大概讲解了编译器的工作原理，前端和后端的工作，以及编译器的优化策略。接下来就是一些具体的优化技术了，希望结合 LLVM 来进行深入学习吧。
