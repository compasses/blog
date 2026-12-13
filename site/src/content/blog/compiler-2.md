---
title: "编译器优化 Part 2：Control Flow & 常量传播优化"
description: ""
pubDate: 2026-12-13
tags: ["编译器", "优化"]
---

上一节课大概了解了编译器的工作原理、HIR，HIR 是编译器优化的基础，Control Flow 和 Data Flow 都是基于 HIR，更容易抽象和分析。编译优化有很多理论知识，其实这块内容要学习的内容比较多，网上也有其他的课程也可以用来补充学习，比如[Program Analysis](https://www.youtube.com/watch?v=PS-4yD5WgCQ&list=PLBmY8PAxzwIEGtnJiucyGAnwWpxACE633)，书籍：《Advanced Compiler Design and Implementation》和 文章：A UNIFIED APPROACH TO GLOBAL PROGRAM OPTIMIZATION 等等。有些基本的概念，还是需要梳理理解下。

# Control Flow

控制流分析的载体是 CFG 即 Control Flow Graph：基本块为定点，基本块之间的转移为边，有两个特殊的顶点分别是 entry 和 exit。例如上节课的 HIR 对应的CFG：

<div class="code-columns hir-cfg-columns">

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

```plaintext
// graphviz
digraph CFG {
    graph [rankdir=TB, margin=0, pad=0.1, ranksep=0.38, nodesep=0.7, splines=spline,
           outputorder=edgesfirst, bgcolor="transparent"];
    node [shape=box, style="rounded,filled", margin="0.14,0.08",
          fontname="Arial", fontsize=10.5, color="#63749b", fillcolor="#f5f7fc",
          fontcolor="#273451", penwidth=1.2];
    edge [color="#596a86", penwidth=1.15, arrowsize=0.65];

    entry [label="entry", shape=ellipse, style="filled", fillcolor="#e8efff", color="#5870aa"];
    exit [label="exit", shape=ellipse, style="filled", fillcolor="#e9f6ee", color="#558467"];
    b1 [label="BB1", fillcolor="#eef3ff"];
    b2 [label="BB2"];
    b3 [label="BB3"];
    b4 [label="BB4"];
    b5 [label="BB5", fillcolor="#eef8f1", color="#5f8c6c"];

    entry -> b1 [weight=12];
    b1 -> b2 [weight=12];
    b2 -> b3 [weight=12];
    b3 -> b4 [weight=12];
    b4 -> b5 [weight=12];
    b5 -> exit [weight=12];

    b1 -> b5 [constraint=false];
    b2 -> b4 [constraint=false];
    b4 -> b2 [constraint=false];
}
```
</div>

本节课看另一个函数 bit_scan_reverse，它的作用是返回 n 的最高位 1 的位置，例如 n = 0b10100000，返回 7。
```cpp
int bit_scan_reverse(unsigned n)
{
    int bitsize = sizeof(n) * CHAR_BIT;
    for (int i = 0; i < bitsize; ++i)
    {
        int idx = bitsize - i - 1;
        if (((n >> idx) & 1) == 1)
            return idx;
    }
    return bitsize;
}
```

看 bit_scan_reverse 的 CFG 的第一个版本：

<div class="code-columns hir-cfg-columns">

```
int bit_scan_reverse(unsigned n)
{
    BB1: int bitsize = 64;
         int i = 0;
         if (i >= bitsize) goto BB4; else goto BB2;
    BB2:
        ip1 = i + 1;
        idx = bitsize - ip1;
        ns = n >> idx;
        na = ns & 1;
        if (na == 1) goto BB5; else goto BB3;
    BB3:
        i = i + 1;
        if (i < bitsize) goto BB2 else goto BB4;
    BB4:
        return bitsize;
    BB5:
        return idx;
}
```

```plaintext
// graphviz
digraph CFG {
    graph [rankdir=TB, margin=0, pad=0.1, ranksep=0.38, nodesep=0.7, splines=spline,
           outputorder=edgesfirst, bgcolor="transparent"];
    node [shape=box, style="rounded,filled", margin="0.14,0.08",
          fontname="Arial", fontsize=10.5, color="#63749b", fillcolor="#f5f7fc",
          fontcolor="#273451", penwidth=1.2];
    edge [color="#596a86", penwidth=1.15, arrowsize=0.65];

    entry [label="entry", shape=ellipse, style="filled", fillcolor="#e8efff", color="#5870aa"];
    exit [label="exit", shape=ellipse, style="filled", fillcolor="#e9f6ee", color="#558467"];
    b1 [label="BB1", fillcolor="#eef3ff"];
    b2 [label="BB2"];
    b3 [label="BB3"];
    b4 [label="BB4"];
    b5 [label="BB5", fillcolor="#eef8f1", color="#5f8c6c"];

    entry -> b1 [weight=12];
    b1 -> b2 [weight=12];
    b2 -> b3 [weight=12];
    b3 -> b4 [weight=12];
    b4 -> exit [weight=12];
    b5 -> exit [weight=12];

    b1 -> b4 [constraint=false];
    b2 -> b5 [constraint=false];
    b3 -> b2 [constraint=false];
}
```
</div>

这个 CFG 有两个基本块都通向 exit，看第二个版本：

<div class="code-columns hir-cfg-columns">

```
int bit_scan_reverse(unsigned n)
{
    BB1: int bitsize = 64;
         int reval = bitsize;
         int i = 0;
         if (i >= bitsize) goto BB5; else goto BB2;
    BB2:
        ip1 = i + 1;
        idx = bitsize - ip1;
        ns = n >> idx;
        na = ns & 1;
        if (na == 1) goto BB4; else goto BB3;
    BB3:
        i = i + 1;
        if (i < bitsize) goto BB2 else goto BB5;
    BB4:
        reval = idx;
        goto BB5;
    BB5:
        return reval;
}
```

```plaintext
// graphviz
digraph CFG {
    graph [rankdir=TB, margin=0, pad=0.1, ranksep=0.38, nodesep=0.7, splines=spline,
           outputorder=edgesfirst, bgcolor="transparent"];
    node [shape=box, style="rounded,filled", margin="0.14,0.08",
          fontname="Arial", fontsize=10.5, color="#63749b", fillcolor="#f5f7fc",
          fontcolor="#273451", penwidth=1.2];
    edge [color="#596a86", penwidth=1.15, arrowsize=0.65];

    entry [label="entry", shape=ellipse, style="filled", fillcolor="#e8efff", color="#5870aa"];
    exit [label="exit", shape=ellipse, style="filled", fillcolor="#e9f6ee", color="#558467"];
    b1 [label="BB1", fillcolor="#eef3ff"];
    b2 [label="BB2"];
    b3 [label="BB3"];
    b4 [label="BB4"];
    b5 [label="BB5", fillcolor="#eef8f1", color="#5f8c6c"];

    entry -> b1 [weight=12];
    b1 -> b2 [weight=12];
    b2 -> b3 [weight=12];
    b2 -> b4 [weight=12];
    b4 -> b5 [weight=12];
    b5 -> exit [weight=12];

    b1 -> b5 [constraint=false];
    b3 -> b2 [constraint=false];
    b3 -> b5 [constraint=false];
}
```
</div>

看同样的代码他们的 CFG 却大相径庭，所以CFG 可以做任意变换，不会改变函数的语义。

# 偏序、格
程序分析优化，需要变成一种可计算的范式，可计算就需要数学上的一些形式定义。Lattice 格、偏序集等是分析控制流和优化分析的基础。这里的理解也可能偏浅显，希望后续深入了解后，也可以返回做更多的探讨。
[Lattice](https://zh.wikipedia.org/wiki/%E6%A0%BC_(%E6%95%B0%E5%AD%A6))，如同定义一样，首先它是一个集合，非空有限子集有一个上确界（并）和下确界（交），要求的是每两个元素都有一个最大下界和最小上界。
[Hasse 图](https://zh.wikipedia.org/wiki/%E5%93%88%E6%96%AF%E5%9C%96)是 Lattice 格的一种可视化表示，它展示了 Lattice 格的所有元素以及元素之间的关系，是一种图形形式的对偏序集的传递简约。例如下图是集合 {x, y, z} 的幂集按包含偏序排序的 Hasse 图：
![Hasse_diagram_of_powerset_of_3](../imgs/Hasse_di.webp)

首先：格中的元素不是程序值，而是 “分析信息”，程序运行时，某个变量**x**的取值有多种可能：
- x 一定等于 3；
- x 的值未知；
- 这个程序点不可达。

| 分析 | 一个程序点上的信息 |
| --- | --- |
| 到达定义 | 哪些赋值可能到达这里 |
| 活跃变量 | 哪些变量的当前值将来可能被使用 |
| 可用表达式 | 哪些表达式在所有到达路径上都已经计算，且没有失效 |
| 常量传播 | 哪些变量能确定为常量 |
| 区间分析 | 变量可能落在哪些数值区间 |

**偏序比较的是这些信息，而不是整数本身的大小。** 偏序让信息间的关系变得可以比较计算。一个偏序关系 $\sqsubseteq$ 满足三条性质：
1. **自反性**
$$
a \sqsubseteq a
$$
2. **反对称性**
$$
a \sqsubseteq b \land b \sqsubseteq a \Longrightarrow a = b
$$
3. **传递性**
$$
a \sqsubseteq b \land b \sqsubseteq c \Longrightarrow a \sqsubseteq c
$$

可以通过一个精度的偏序信息来加深理解，$a\sqsubseteq b$ 表示 a 比 b 更精确，或者精度相同。
假设 $\gamma(a)$ 表示抽象信息 a 所允许的具体程序状态集合，则这一约定对应于：
$$
a \sqsubseteq b  \Longrightarrow \gamma(a) \sqsubseteq \gamma(b)
$$
例如：

$\gamma(x=3)=\{s\mid s(x)=3\}$

$\gamma(x\text{ 未知})=\{s\mid s(x)\text{ 可以是任意整数}\}$

因此：

$(x=3)\sqsubseteq(x\text{ 未知})$。
因为“等于 3”允许的状态更少，约束更强，也更精确。即信息越多，约束越严格。这里也就有了对格更加进一步的认识：
格：保证两份信息可以得到明确的共同界。偏序只告诉我们哪些元素可以比较，还不足以支撑数据流汇合。
格进一步要求：任意两个元素都有：
- **meet：最大下界**；
- **join：最小上界**。

**Join：最精确的共同保守合并**

$a\sqcup b$ 满足：

$a\sqsubseteq a\sqcup b,
\qquad
b\sqsubseteq a\sqcup b$


而且，对于任何共同上界 c：

$a\sqsubseteq c \land b\sqsubseteq c
\Longrightarrow
a\sqcup b\sqsubseteq c$

在精度序下，这意味着：
既覆盖 a 的所有可能情况，又覆盖 b 的所有可能情况；在所有能做到这一点的信息中，选择最精确的那个。
这正是控制流汇合所需要的操作。
一条分支得到 $x=2$，另一条得到 $x=3$，我们不能只选择其中一个。

因此：

$(x = 2) \sqcup (x = 3) = (x = \text{未知})$

如果分析域只会表示 “常量或未知”，未知就是最精确的可表示合并。

如果分析域还能表示有限值集合，则可以得到：
$\{2\}\sqcup\{3\}=\{2,3\}$
如果采用区间域，则可以得到：
$[2,2]\sqcup[3,3]=[2,3]$

**同一次路径合并，不同抽象域会损失不同程度的信息。**

**Meet：同时满足两份约束**

$a\sqcap b$ 是最大下界：

$a\sqcap b\sqsubseteq a,
\qquad
a\sqcap b\sqsubseteq b$

在精度序下，可以理解为把两份约束同时施加。

例如：

$[0,10]\sqcap[5,20]=[5,10]$

但：

$(x=2)\sqcap(x=3)=\bot$

这里 $\bot$ 表示没有具体状态能同时满足这两个约束。
因此：
- **join 更像 “可能来自任意一条路径”**；
- **meet 更像 “同时满足两项条件”**。

接下来的问题就是，什么时候使用 join，什么时候使用 meet？这个是由具体的分析域来决定的。

- 到达定义：may 分析，用并集表示。
- 活跃变量：may 分析，用并集表示。

其实这里都变得容易理解了，不同分支上的信息，需要合并时，用 join；需要同时满足时，用 meet。比如有多个定义表达式，这些定义都需要保留，不能丢失。可用表达式，表示表达式是不是固定可用，用 meet，需要在不同路径上都要满足。

| 分析 | 集合表示什么 | 精度序 | 控制流合并 |
| --- | --- | --- | --- |
| 到达定义 | 可能出现的定义 | 包含序 | 并集 |
| 活跃变量 | 可能在未来被使用的变量 | 包含序 | 并集 |
| 可用表达式 | 所有路径都保证成立的事实 | 反向包含序 | 交集 |

# 常量传播
接下来看第一个优化：常量传播。常量传播需要证明一个表达式在整个计算过程中不会改变，
常量传播对于直线代码会非常容易，例如单个基本块的代码：
```
x = 10;
z = read();
y = 2 * x;
w = x + y;

折叠为：
x = 10;
z = read();
y = 20;
w = 30;
```

如果CFG 更加复杂，有汇合点，同一个变量可能从不同前驱带来不同值；有循环，回边又会把后续迭代的状态送回较早的块。因此问题从局部替换变成了全局数据流求解。一个变量在某个分支上传播，在另一个分支上如何证明是常量？这里就需要上述格、偏序的理论知识了。

**$\top$：表示overdef**
**$\bot$：表示undef**
- $\bot$：最精确的元素，通常表示 “不可能／不可达”；
- $\top$：最不精确的元素，通常表示 “什么都可能／没有有效约束”。

假设一个前驱块说明 $x = 5$，另一个前驱块说明 $x = 3$。在两条路径的汇合点，$x$ 应变成
$overdefined$：两条路径都定义了它，但给出了不同常量。同样的，如果一条输入路径的抽象状态为 $undefined$，另一条为 5，合并结果是 5。哪种格运算满足这些规则？答案是 join。常量传播在控制流汇合处使用 join：

<div class="code-columns">

```plaintext
// graphviz
digraph ConstantConflict {
    graph [rankdir=TB, margin=0, pad=0.04, ranksep=0.32, nodesep=0.28, bgcolor="transparent"];
    node [shape=box, style="rounded,filled", margin="0.14,0.08",
          fontname="Arial", fontsize=10.5, color="#63749b",
          fillcolor="#f5f7fc", fontcolor="#273451", penwidth=1.2];
    edge [color="#596a86", penwidth=1.15, arrowsize=0.65];

    x5 [label="x = 5"];
    x3 [label="x = 3"];
    overdef [label="x = overdef", fillcolor="#fff3eb", color="#b66a45"];

    x5 -> overdef;
    x3 -> overdef;
    { rank=same; x5; x3; }
}
```

```plaintext
// graphviz
digraph ConstantUndef {
    graph [rankdir=TB, margin=0, pad=0.04, ranksep=0.32, nodesep=0.28, bgcolor="transparent"];
    node [shape=box, style="rounded,filled", margin="0.14,0.08",
          fontname="Arial", fontsize=10.5, color="#63749b",
          fillcolor="#f5f7fc", fontcolor="#273451", penwidth=1.2];
    edge [color="#596a86", penwidth=1.15, arrowsize=0.65];

    x5 [label="x = 5"];
    undef [label="x = undef"];
    result [label="x = 5", fillcolor="#eef8f1", color="#5f8c6c"];

    x5 -> result;
    undef -> result;
    { rank=same; x5; undef; }
}
```

</div>

$\bot \lor 5 = 5$

$5 ∨ 5 = 5$

$5 \lor 3 = \top$

$\top \lor x = \top$

对多个变量，向量逐分量 join：
$(0, 1, 1, \bot) \lor (1, 0, 1, \bot) = (\top, \top, 1, \bot)$

接下来看一个含有循环的程序：

<div class="code-columns hir-cfg-columns">

```
BB1: i = 0; x = 1; y = 1;
     goto BB2;
BB2: x = x * i;
     i = i + 1;
     y = y * y;
     if (i < 10) goto BB2; else goto BB3;
BB3: p = x + y;

```

```plaintext
// graphviz
digraph CFG {
    graph [rankdir=TB, margin=0, pad=0.1, ranksep=0.38, nodesep=0.7, splines=spline,
           outputorder=edgesfirst, bgcolor="transparent"];
    node [shape=box, style="rounded,filled", margin="0.14,0.08",
          fontname="Arial", fontsize=10.5, color="#63749b", fillcolor="#f5f7fc",
          fontcolor="#273451", penwidth=1.2];
    edge [color="#596a86", penwidth=1.15, arrowsize=0.65];

    b1 [label="BB1"];
    b2 [label="BB2"];
    b3 [label="BB3"];

    b1 -> b2 [weight=12];
    b2 -> b2 [weight=12];
    b2 -> b3 [weight=12];
}
```

</div>

每个基本块都有一些变量定义，基本块之间就存在变量传递函数，考虑由程序中所有变量组成的向量 $(i,x,y,p)$。传递函数描述一个基本块对这个向量的作用。

$F\_BB1(i,x,y,p) = (0,1,1,p)$

$F\_BB2(i,x,y,p) = (i+1, x*i, y*y, p)$

$F\_BB3(i,x,y,p) = (i,x,y,x+y)$

有了块传递的函数表示，下一步就可以描述输入、输出的信息表示。
$$
\begin{aligned}
IN[BB1] &= ENTRY \\
OUT[BB1] &= F_{BB1}(IN[BB1]) \\
IN[BB2] &= OUT[BB1] \lor OUT[BB2] \\
OUT[BB2] &= F_{BB2}(IN[BB2]) \\
IN[BB3] &= OUT[BB2] \\
OUT[BB3] &= F_{BB3}(IN[BB3])
\end{aligned}
$$

那么常量传播就是需要函数的不动点：如果某个值 x 满足 F(x) = x，它就是函数 F 的不动点。给出整个算法的实现：

```cpp
void propagate_copies(Function F) {
    auto M = Map<BB, LatticeVector>;
    auto N = F.nvars();

    for (auto BB : F.all_blocks())
        M[BB] = LatticeVector{N, bottom};

    for (;;)
        if (!propagate_step(F, M, N)) break;

    for (auto BB : F.all_blocks)
        for (auto [V, S] : zip(F.all_vars, M[BB]))
            if (S != bottom and S != top) F.replace_in_block(BB, V, S);
}
```
其中 $propagate\_step$ 是一个函数，用于更新 $M$：
```cpp
void propagate_step(Function F, Map<auto, auto>& M, int N) {
    Changed = false;
    for (auto BB : F.all_blocks) {
        auto MIn = LatticeVector{N, bottom};
        for (auto Pred : preds(BB))
            MIn = join(MIn, M[Pred]);

        auto MOut = TransitionFunc(BB, MIn);
        if (M[BB] != MOut)
            tie(M[BB], Changed) = (MOut, true);
    }
    return Changed;
}
```

有几个点需要深入理解：
- 首先构造，LatticeVector，初始变量的向量，格值的初始值，没有定义的就是用 undefined，$\bot$。
- 传播步骤里面，对每个基本块， MIn  join 前驱块的输出向量，得到当前基本块的输入向量 MIn。
- 然后计算它的输出向量 MOut，即当前基本块的传递函数 $F_{BB}(MIn)$。
- 如果 MOut 与 $M[BB]$ 不同，说明 MOut 是一个新值，需要更新 M[BB]，并标记 Changed 为 true。
- 如果没有循环结构，那么 propagate_step 会在扫描完一次所有 block 后结束，在主函数propagate_copies中也就不需要循环扫描了。

里做的事情可以概括为：join 常量信息，并迭代到不动点。这种框架是 SSA 之前经典数据流分析的基础，今天仍然被使用。
回到开始的例子，手动计算一下：

| 扫描轮次 | 块 | i | x | y | p | 是否改变 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | BB1 | 0 | 1 | 1 | $\bot$ | 是 |
| 1 | BB2 | 1 | 0 | 1 | $\bot$ | 是 |
| 1 | BB3 | 1 | 0 | 1 | 1 | 是 |
| 2 | BB1 | 0 | 1 | 1 | $\bot$ | 否 |
| 2 | BB2 | $\top$ | $\top$ | 1 | $\bot$ | 是 |
| 2 | BB3 | $\top$ | $\top$ | 1 | $\top$ | 是 |
| 3 | 所有块 | — | — | — | — | 否，状态与第 2 轮相同 |

可以看出只有y 变量是常量，其他变量都是 overdef，也就是 y 是一个不动点，可以直接替换。

这节课有个插入排序的训练，构造其 HIR 和 CFG：

```cpp
void insertion_sort(int *a, int n) {
    for (int i = 1; i < n; ++i) {
        int key = a[i], j = i - 1;
        while (j >= 0 && a[j] > key) { a[j + 1] = a[j]; --j; }
        a[j + 1] = key;
    }
}

void insertion_sort(int *a, int n) {
    BB1: i = 1;
         goto BB2;
    BB2: if (i < n) goto BB3; else goto BB9;
    BB3: addr = a + i;
         key = *addr
         j = i - 1;
         goto BB4;
    BB4: if (j >= 0) goto BB5; else goto BB7;
    BB5: addr = a + j;
         item = *addr;
         if (item > key) goto BB6; else goto BB7;
    BB6: ip = j + 1;
         dst = a + ip;
         *dst = item;
         j = j - 1;
         goto BB4;
    BB7: ip = j + 1;
         dst = a + ip;
         *dst = key;
        goto BB8;
    BB8: i = i + 1;
         goto BB2;
    BB9:
        return;
}
```


```plaintext
// graphviz
digraph CFG {
    graph [rankdir=TB, margin=0, pad=0.1, ranksep=0.38, nodesep=0.7, splines=spline,
           outputorder=edgesfirst, bgcolor="transparent"];
    node [shape=box, style="rounded,filled", margin="0.14,0.08",
          fontname="Arial", fontsize=10.5, color="#63749b", fillcolor="#f5f7fc",
          fontcolor="#273451", penwidth=1.2];
    edge [color="#596a86", penwidth=1.15, arrowsize=0.65];

    entry [label="entry", shape=ellipse, style="filled", fillcolor="#e8efff", color="#5870aa"];
    exit [label="exit", shape=ellipse, style="filled", fillcolor="#e9f6ee", color="#558467"];
    b1 [label="BB1", fillcolor="#eef3ff"];
    b2 [label="BB2"];
    b3 [label="BB3"];
    b4 [label="BB4"];
    b5 [label="BB5"];
    b6 [label="BB6"];
    b7 [label="BB7"];
    b8 [label="BB8"];
    b9 [label="BB9"];

    entry -> b1 [weight=12];
    b1 -> b2 [weight=12];
    b2 -> b3 [weight=12];
    b2 -> b9 [weight=12];
    b3 -> b4 [weight=12];
    b4 -> b5 [weight=12];
    b4 -> b7 [weight=12];
    b5 -> b6 [weight=12];
    b5 -> b7 [weight=12];
    b6 -> b4 [weight=12];
    b7 -> b8 [weight=12];
    b8 -> b2 [weight=12];
    b9 -> exit [weight=12];
}
```
